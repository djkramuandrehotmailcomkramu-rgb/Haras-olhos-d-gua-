/* Mapa de talhões — offline. App: rede primeiro (pega atualização) com cache de reserva. Mapa: cache primeiro. */
const VERSION = 'mapa-colheita-v1.1.1';
const TILES = 'mapa-colheita-tiles';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
const TILE_HOSTS = ['server.arcgisonline.com', 'tile.openstreetmap.org'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mapa-colheita-') && k !== VERSION && k !== TILES).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (TILE_HOSTS.includes(u.hostname)) { e.respondWith(tile(req)); return; }
  if (u.origin !== location.origin) return;
  e.respondWith(shell(req));
});

async function tile(req) {
  const c = await caches.open(TILES);
  const hit = await c.match(req.url, { ignoreVary: true });
  if (hit) return hit;
  try {
    let r;
    try { r = await fetch(req.url, { mode: 'cors' }); } catch (_) { r = await fetch(req); }
    if (r && r.ok) c.put(req.url, r.clone());
    return r;
  } catch (_) { return new Response('', { status: 504 }); }
}

async function shell(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req, { ignoreSearch: true });
  try {
    const ctl = new AbortController();
    const t = hit ? setTimeout(() => ctl.abort(), 4000) : null;
    const r = await fetch(req, { signal: ctl.signal, cache: 'no-cache' });
    if (t) clearTimeout(t);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (_) {
    return hit || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
  }
}
