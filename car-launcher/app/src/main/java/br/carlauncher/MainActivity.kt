package br.carlauncher

import android.app.Activity
import android.content.*
import android.media.MediaMetadata
import android.media.session.*
import android.os.Bundle
import android.provider.Settings
import android.view.*
import android.widget.*
import java.util.concurrent.Executors

class MainActivity : Activity() {

    private val io = Executors.newSingleThreadExecutor()
    private var apps: List<AppInfo> = emptyList()
    private lateinit var prefs: SharedPreferences

    private lateinit var home: View
    private lateinit var drawer: View
    private lateinit var dock: LinearLayout
    private lateinit var grid: GridView
    private lateinit var title: TextView
    private lateinit var artist: TextView
    private lateinit var play: ImageButton
    private lateinit var perm: TextView

    private var controller: MediaController? = null
    private var msm: MediaSessionManager? = null

    private val controllerCb = object : MediaController.Callback() {
        override fun onMetadataChanged(m: MediaMetadata?) = renderMedia()
        override fun onPlaybackStateChanged(s: PlaybackState?) = renderMedia()
        override fun onSessionDestroyed() { controller = null; renderMedia() }
    }
    private val sessionsCb = MediaSessionManager.OnActiveSessionsChangedListener { pickController(it) }

    private val pkgReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) = loadApps()
    }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        setContentView(R.layout.activity_main)
        prefs = getSharedPreferences("launcher", MODE_PRIVATE)
        home = findViewById(R.id.home); drawer = findViewById(R.id.drawer)
        dock = findViewById(R.id.dock); grid = findViewById(R.id.grid)
        title = findViewById(R.id.title); artist = findViewById(R.id.artist)
        play = findViewById(R.id.play); perm = findViewById(R.id.perm)
        title.isSelected = true

        findViewById<View>(R.id.allApps).setOnClickListener { showDrawer(true) }
        findViewById<View>(R.id.prev).setOnClickListener { controller?.transportControls?.skipToPrevious() }
        findViewById<View>(R.id.next).setOnClickListener { controller?.transportControls?.skipToNext() }
        play.setOnClickListener {
            val c = controller ?: return@setOnClickListener
            if (c.playbackState?.state == PlaybackState.STATE_PLAYING) c.transportControls.pause()
            else c.transportControls.play()
        }
        perm.setOnClickListener { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }

        grid.setOnItemClickListener { _, _, pos, _ -> launch(grid.adapter.getItem(pos) as AppInfo) }
        grid.setOnItemLongClickListener { _, _, pos, _ ->
            pin((grid.adapter.getItem(pos) as AppInfo).pkg); true
        }

        val f = IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED); addAction(Intent.ACTION_PACKAGE_REMOVED)
            addDataScheme("package")
        }
        registerReceiver(pkgReceiver, f)
        loadApps()
    }

    override fun onResume() {
        super.onResume()
        showDrawer(false)
        connectMedia()
    }

    override fun onNewIntent(i: Intent?) {
        super.onNewIntent(i)
        showDrawer(false)   // botão Home sempre volta para a tela inicial
    }

    override fun onBackPressed() { if (drawer.visibility == View.VISIBLE) showDrawer(false) }

    override fun onDestroy() {
        unregisterReceiver(pkgReceiver)
        msm?.removeOnActiveSessionsChangedListener(sessionsCb)
        controller?.unregisterCallback(controllerCb)
        io.shutdown()
        super.onDestroy()
    }

    // ---------- apps ----------
    private fun loadApps() = io.execute {
        val pm = packageManager
        val list = pm.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0
        ).filter { it.activityInfo.packageName != packageName }
            .map {
                AppInfo(it.loadLabel(pm).toString(), it.activityInfo.packageName,
                    ComponentName(it.activityInfo.packageName, it.activityInfo.name), it.loadIcon(pm))
            }.sortedBy { it.label.lowercase() }
        runOnUiThread {
            apps = list
            grid.adapter = AppAdapter(list)
            renderDock()
        }
    }

    private fun launch(a: AppInfo) {
        startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            .setComponent(a.component).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED))
    }

    private fun favorites(): MutableList<String> {
        val saved = prefs.getString("fav", null)
        if (saved != null) return saved.split(",").filter { it.isNotBlank() }.toMutableList()
        // padrão: primeiros apps conhecidos que estiverem instalados
        val known = listOf("com.google.android.apps.maps", "com.waze", "com.spotify.music",
            "com.google.android.youtube", "com.android.dialer", "com.google.android.dialer", "com.android.settings")
        val installed = apps.map { it.pkg }.toSet()
        return known.filter { it in installed }.take(5).toMutableList()
    }

    private fun pin(pkg: String) {
        val f = favorites()
        if (pkg in f) f.remove(pkg) else { if (f.size >= 6) f.removeAt(0); f.add(pkg) }
        prefs.edit().putString("fav", f.joinToString(",")).apply()
        renderDock()
        Toast.makeText(this, if (pkg in f) "Fixado na tela inicial" else "Removido da tela inicial", Toast.LENGTH_SHORT).show()
    }

    private fun renderDock() {
        dock.removeAllViews()
        val byPkg = apps.associateBy { it.pkg }
        val d = resources.displayMetrics.density
        favorites().mapNotNull { byPkg[it] }.forEach { a ->
            val tile = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                setBackgroundResource(R.drawable.tile_bg)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f)
                    .apply { marginEnd = (12 * d).toInt() }
                setOnClickListener { launch(a) }
                setOnLongClickListener { pin(a.pkg); true }
            }
            tile.addView(ImageView(this).apply {
                setImageDrawable(a.icon); layoutParams = LinearLayout.LayoutParams((56 * d).toInt(), (56 * d).toInt())
            })
            tile.addView(TextView(this).apply {
                text = a.label; setTextColor(0xFFF2F5F8.toInt()); textSize = 14f
                maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END; gravity = Gravity.CENTER
            })
            dock.addView(tile)
        }
    }

    private fun showDrawer(show: Boolean) {
        drawer.visibility = if (show) View.VISIBLE else View.GONE
        home.visibility = if (show) View.GONE else View.VISIBLE
    }

    private inner class AppAdapter(val items: List<AppInfo>) : BaseAdapter() {
        override fun getCount() = items.size
        override fun getItem(p: Int) = items[p]
        override fun getItemId(p: Int) = p.toLong()
        override fun getView(p: Int, v: View?, parent: ViewGroup): View {
            val d = resources.displayMetrics.density
            val row = (v as? LinearLayout) ?: LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                setPadding(0, (10 * d).toInt(), 0, (10 * d).toInt())
                setBackgroundResource(R.drawable.tile_bg)
                addView(ImageView(context).apply { layoutParams = LinearLayout.LayoutParams((56 * d).toInt(), (56 * d).toInt()) })
                addView(TextView(context).apply {
                    setTextColor(0xFFF2F5F8.toInt()); textSize = 13f; maxLines = 1
                    ellipsize = android.text.TextUtils.TruncateAt.END; gravity = Gravity.CENTER
                })
            }
            val a = items[p]
            (row.getChildAt(0) as ImageView).setImageDrawable(a.icon)
            (row.getChildAt(1) as TextView).text = a.label
            return row
        }
    }

    // ---------- mídia ----------
    private fun connectMedia() {
        try {
            val cn = ComponentName(this, MediaListener::class.java)
            val m = msm ?: (getSystemService(MEDIA_SESSION_SERVICE) as MediaSessionManager).also { msm = it }
            m.removeOnActiveSessionsChangedListener(sessionsCb)
            m.addOnActiveSessionsChangedListener(sessionsCb, cn)
            pickController(m.getActiveSessions(cn))
            perm.visibility = View.GONE
        } catch (e: SecurityException) {
            perm.visibility = View.VISIBLE   // falta autorizar o acesso a notificações
        }
    }

    private fun pickController(list: List<MediaController>?) {
        controller?.unregisterCallback(controllerCb)
        controller = list?.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: list?.firstOrNull()
        controller?.registerCallback(controllerCb)
        renderMedia()
    }

    private fun renderMedia() {
        val c = controller
        val md = c?.metadata
        title.text = md?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "Nenhuma música tocando"
        artist.text = md?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: ""
        val playing = c?.playbackState?.state == PlaybackState.STATE_PLAYING
        play.setImageResource(if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play)
    }
}
