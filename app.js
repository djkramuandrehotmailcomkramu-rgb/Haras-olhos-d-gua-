/* Pluviômetro — chuva lançada por talhão. Os dados ficam no aparelho (localStorage). */
(() => {
'use strict';

const KEY = 'pluvio.v2';
// Cadastro: somente os 34 pontos que têm pluviômetro (os ids antigos são mantidos para não perder leituras).
const FIELDS = [['armazem', 'Armazém'],
  ['condominio01', 'Condomínio 01'], ['condominio02', 'Condomínio 02'], ['condominio03', 'Condomínio 03'],
  ['retiro01', 'Retiro 01'], ['retiro02', 'Retiro 02'], ['retiro03', 'Retiro 03'],
  ...[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]
    .map(n => [(n === 8 || n >= 22 ? 'th' : 'it') + String(n).padStart(2, '0'), 'TH ' + String(n).padStart(2, '0')])]
  .map(([id, name]) => ({ id, name }));
const FIELD = Object.fromEntries(FIELDS.map(f => [f.id, f]));
// Pluviômetros numerados: cada um vale para os talhões da sua cobertura (ordem da mensagem de coleta). As leituras continuam guardadas por talhão.
const GROUPS = [['TH 20', 'Retiro 01', 'Retiro 02', 'Retiro 03'], ['TH 19', 'Condomínio 02'], ['Condomínio 03'], ['Condomínio 01'],
  ['TH 18', 'TH 17'], ['TH 16'], ['TH 11', 'TH 12'], ['TH 26'], ['TH 25', 'TH 24'], ['TH 23', 'TH 22', 'Armazém'], ['TH 10', 'TH 09'],
  ['TH 14', 'TH 13'], ['TH 15'], ['TH 27'], ['TH 28'], ['TH 29'], ['TH 30'], ['TH 06'], ['TH 07', 'TH 08'], ['TH 05'], ['TH 04', 'TH 21']];
const coverText = names => { // ex.: "TH 20, Retiro 01, 02, 03"
  const out = []; let last = null;
  for (const n of names.map(x => x.replace('Condomínio', 'Cond.'))) {
    const m = n.match(/^(.*?)\s*(\d+)$/);
    if (!m) { out.push(n); last = null; } else if (last === m[1]) out.push(m[2]); else { out.push(`${m[1]} ${m[2]}`); last = m[1]; }
  }
  return out.join(', ');
};
const BYNAME = Object.fromEntries(FIELDS.map(f => [f.name, f]));
const GAUGES = GROUPS.map((names, i) => ({ id: 'p' + String(i + 1).padStart(2, '0'), num: String(i + 1).padStart(2, '0'), members: names.map(n => BYNAME[n].id), cover: coverText(names) }));
const GAUGE = Object.fromEntries(GAUGES.map(g => [g.id, g]));
const GAUGE_OF = Object.fromEntries(GAUGES.flatMap(g => g.members.map(id => [id, g])));
if (FIELDS.some(f => !GAUGE_OF[f.id])) throw new Error('Talhão sem pluviômetro'); // garante que nenhum talhão fica de fora
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = {
  chev: '<svg class="chev" viewBox="0 0 7 12"><path d="m1 1 5 5-5 5"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3m0 0L8 7m4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7 6-7Zm3 4 5 6m0-6-5 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

/* ---------- datas e números ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const br = s => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const brShort = s => s.slice(8) + '/' + s.slice(5, 7);
const dayName = s => s === today() ? 'Hoje' : s === addDays(today(), -1) ? 'Ontem'
  : toDate(s).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
const fmt = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const short = n => n.replace('Condomínio ', 'C').replace('Retiro ', 'R').replace('Armazém', 'Arm').replace('TH ', '');
const tileName = n => n.replace('Condomínio', 'Cond.');

/* ---------- estado ---------- */
const defaultSeason = () => { const d = new Date(); return `${d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1}-09-01`; };
function load() {
  const base = { settings: { farm: 'Fazenda Itaguaia', user: '', season: defaultSeason(), lastBackup: 0, seed: 0 }, readings: [] };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}'), st = { ...base.settings, ...s.settings };
    if (st.farm === "Haras Olhos d'Água") st.farm = base.settings.farm; // nome provisório das primeiras versões
    return { settings: st, readings: s.readings || [] };
  } catch { return base; }
}
let db = load();
function importSeed() { // coletas da planilha, embutidas no app; entram uma vez por versão da planilha
  const C = window.COLETAS; if (!C || db.settings.seed >= C.version) return;
  const map = new Map(db.readings.map(r => [r.id, r])), now = Date.now();
  for (const [date, row] of Object.entries(C.days)) for (const [fieldId, mm] of Object.entries(row)) {
    const id = fieldId + '|' + date; map.set(id, { id, fieldId, date, mm, user: 'Planilha', updatedAt: now, deleted: false });
  }
  db.readings = [...map.values()]; db.settings.seed = C.version;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
}
importSeed();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { toast('Sem espaço para salvar no aparelho'); } };
const ui = { tab: 'home', period: 'd7', allRank: false, update: null, busy: false, year: new Date().getFullYear(), hist: 'all', hyear: new Date().getFullYear() };
const readings = () => db.readings.filter(r => !r.deleted && FIELD[r.fieldId]);
const getReading = (fid, date) => db.readings.find(r => r.id === fid + '|' + date && !r.deleted);

const PERIODS = [['d1', 'Hoje'], ['d7', '7 dias'], ['d30', '30 dias'], ['safra', 'Safra']];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const isMonth = p => /^m\d{4}-\d\d$/.test(p); // período de um mês: "m2026-11"
const monthKey = (y, m) => `m${y}-${String(m + 1).padStart(2, '0')}`;
const clampYear = y => Math.min(Math.max(y, 2020), new Date().getFullYear() + 1);
const periodLabel = p => isMonth(p) ? `${MESES[+p.slice(6, 8) - 1]}/${p.slice(1, 5)}` : PERIODS.find(x => x[0] === p)[1];
function range(p = ui.period) {
  const to = today();
  if (p === 'd1') return { from: to, to };
  if (p === 'd7') return { from: addDays(to, -6), to };
  if (p === 'd30') return { from: addDays(to, -29), to };
  if (isMonth(p)) {
    const y = +p.slice(1, 5), m = +p.slice(6, 8), from = `${y}-${pad(m)}-01`, end = iso(new Date(y, m, 0));
    return { from, to: from > to || end <= to ? end : to };
  }
  return { from: db.settings.season > to ? to : db.settings.season, to };
}
const periodText = (p = ui.period) => { const { from, to } = range(p); return from === to ? br(to) : `${br(from)} a ${br(to)}`; };

/* ---------- cálculo ---------- */
function index() { // talhão -> { data: mm }
  const m = {};
  for (const r of readings()) (m[r.fieldId] ??= {})[r.date] = r.mm;
  return m;
}
function farmDays(idx) { // média simples dos pontos lidos em cada dia (nem todos têm área conhecida)
  const acc = {};
  for (const f of FIELDS) for (const [d, mm] of Object.entries(idx[f.id] || {})) { const a = acc[d] ??= [0, 0]; a[0] += mm; a[1] += 1; }
  return Object.fromEntries(Object.entries(acc).map(([d, a]) => [d, a[0] / a[1]]));
}
function gaugeDays(g, idx) { // chuva diária do pluviômetro = média dos talhões que ele cobre
  const acc = {};
  for (const id of g.members) for (const [d, mm] of Object.entries(idx[id] || {})) { const a = acc[d] ??= [0, 0]; a[0] += mm; a[1] += 1; }
  return Object.fromEntries(Object.entries(acc).map(([d, a]) => [d, a[0] / a[1]]));
}
const sumRange = (days, from, to) => { let s = 0; for (const d in days) if (d >= from && d <= to) s += days[d]; return s; };
function stats(p = ui.period) {
  const { from, to } = range(p), idx = index(), farm = farmDays(idx);
  const rows = FIELDS.map(f => {
    const days = idx[f.id] || {}, n = Object.keys(days).filter(d => d >= from && d <= to).length;
    return { f, n, mm: sumRange(days, from, to) };
  });
  const ranked = [...rows].sort((a, b) => b.mm - a.mm || a.f.name.localeCompare(b.f.name));
  const withData = rows.filter(r => r.n);
  const byId = Object.fromEntries(rows.map(r => [r.f.id, r]));
  const grows = GAUGES.map(g => { const rs = g.members.map(id => byId[id]), ok = rs.filter(r => r.n); return { g, n: Math.max(...rs.map(r => r.n)), mm: ok.length ? ok.reduce((a, r) => a + r.mm, 0) / ok.length : 0 }; });
  const granked = [...grows].sort((a, b) => b.mm - a.mm || a.g.num.localeCompare(b.g.num));
  const gdata = grows.filter(r => r.n);
  return { from, to, idx, farm, rows, ranked, grows, granked, gmax: granked[0].mm, glow: gdata.length ? gdata.reduce((m, r) => r.mm < m.mm ? r : m) : null, mean: sumRange(farm, from, to), max: ranked[0].mm,
    rained: rows.filter(r => r.mm > 0).length, read: withData.length,
    low: withData.length ? withData.reduce((m, r) => r.mm < m.mm ? r : m) : null,
    rainDays: Object.keys(farm).filter(d => d >= from && d <= to && farm[d] > 0).length };
}
const delta = (mm, mean) => { if (!(mean > 0)) return ''; const p = Math.round((mm / mean - 1) * 100); return `<span class="${p >= 0 ? 'up' : 'dn'}">${p > 0 ? '+' : ''}${p}% da média</span>`; };

/* ---------- base de interface ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }
const buzz = () => navigator.vibrate?.(8);
const chips = (cur, act = 'period') => `<div class="chips">${PERIODS.map(([id, l]) => `<button data-act="${act}" data-id="${id}" class="${id === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const monthRow = (cur, act, yearAct, year) => { // Jan..Dez do ano escolhido; meses sem leituras ficam apagados
  const have = new Set(readings().map(r => r.date.slice(0, 7))), now = today().slice(0, 7);
  return `<div class="mhead"><span>Mês</span><div class="ystep"><button data-act="${yearAct}" data-id="-1" aria-label="Ano anterior">${I.back}</button><b>${year}</b><button data-act="${yearAct}" data-id="1" aria-label="Próximo ano">${I.fwd}</button></div></div>
    <div class="chips months">${MES3.map((l, i) => { const k = monthKey(year, i), key = k.slice(1); return `<button data-act="${act}" data-id="${k}" class="${k === cur ? 'on' : ''}${have.has(key) ? '' : ' nodata'}${key === now ? ' now' : ''}" aria-label="${MESES[i]} de ${year}">${l}</button>`; }).join('')}</div>`;
};
const head = (title, right = '') => `<div class="head"><div><div class="cap">${esc(db.settings.farm)}</div><h1>${title}</h1></div>${right}</div>`;
const shareBtn = `<button class="sharebtn" data-act="share" aria-label="Enviar relatório: WhatsApp, PDF ou Excel">${I.share}<span>Enviar</span></button>`;

/* ---------- botão voltar ----------
   Cada janela aberta (ficha, lançamento, teclado, relatório) e cada aba fora do Painel vira uma "camada" no histórico do navegador.
   Voltar fecha só a camada de cima; no Painel avisa antes de sair, em vez de fechar o app. */
const layers = [], hq = [];
let pos = 0, guardOn = false, waiting = false;
function runHq() { // fila de operações no histórico: uma de cada vez, esperando o navegador responder
  if (waiting) return;
  const op = hq.shift(); if (op === undefined) return;
  if (op === 'back') { waiting = true; history.go(-1); setTimeout(() => { if (waiting) { waiting = false; runHq(); } }, 400); }
  else { history.pushState({ pluvio: op }, ''); pos = op; runHq(); }
}
function ensureGuard() { if (!guardOn) { history.pushState({ pluvio: 0 }, ''); guardOn = true; pos = 0; } }
function pushLayer(type, close) { ensureGuard(); layers.push({ type, close }); hq.push(layers.length); runHq(); }
function closeTop() { const l = layers.pop(); if (!l) return; l.close(); hq.push('back'); runHq(); }
addEventListener('popstate', e => {
  const d = e.state?.pluvio;
  if (waiting) { waiting = false; pos = d ?? 0; runHq(); return; }
  if (d === undefined) { // chegou à primeira entrada: avisa e, se voltar de novo, o sistema fecha o app
    while (layers.length) layers.pop().close();
    hq.length = 0; guardOn = false; pos = 0;
    toast('Aperte voltar de novo para sair');
    return;
  }
  pos = d; guardOn = true;
  if (d > layers.length) { waiting = true; history.go(layers.length - d); setTimeout(() => { waiting = false; }, 400); return; } // entrada antiga (depois de recarregar)
  while (layers.length > d) layers.pop().close();
});
if (history.state?.pluvio !== undefined) { history.replaceState({ pluvio: 0 }, ''); guardOn = true; } // recarregou dentro de uma tela: esta entrada vira a base
else if (!history.state?.root) history.replaceState({ root: 1 }, '');
document.addEventListener('click', ensureGuard, true); // o navegador só mantém entradas criadas após um toque do usuário

const sheets = [];
function openSheet(html, { full = false, init } = {}) {
  const w = document.createElement('div');
  w.className = 'wrap' + (full ? ' full' : '');
  w.innerHTML = `<div class="back" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  $('#sheets').append(w); sheets.push(w); w.openedAt = Date.now();
  pushLayer('sheet', () => { const x = sheets.pop(); if (!x) return; x.classList.remove('in'); setTimeout(() => x.remove(), 300); x.onclose?.(); });
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('in')));
  init?.(w);
  return w;
}
function closeSheet() { if (layers.at(-1)?.type !== 'tab') closeTop(); }
const nav = (title, sub = '', left = '') => `<div class="nav">${left || '<span></span>'}<b>${title}${sub ? `<small>${sub}</small>` : ''}</b><button class="ibtn" data-act="close" aria-label="Fechar">${I.close}</button></div>`;

/* ---------- atualização do app ---------- */
const APP_VERSION = '2.8.2'; // mantenha igual ao VERSION de sw.js
const remoteVersion = async () => { // versão publicada no servidor (null = sem internet)
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
  try { const r = await fetch('sw.js?v=' + Date.now(), { cache: 'no-store', signal: ctl.signal }); if (!r.ok) return null; return (await r.text()).match(/VERSION\s*=\s*'pluvio-([^']+)'/)?.[1] ?? null; }
  catch { return null; } finally { clearTimeout(t); }
};
function setUpdate(v) { const newer = v && v !== APP_VERSION ? v : null; if (newer !== ui.update) { ui.update = newer; render({ still: true }); } }
async function updateApp() {
  if (ui.busy) return;
  ui.busy = true; render({ still: true });
  const v = await remoteVersion();
  ui.busy = false;
  if (v === null) { render({ still: true }); return toast('Sem internet. Conecte e tente de novo.'); }
  setUpdate(v); render({ still: true });
  if (v === APP_VERSION) return toast('Você já está na versão mais recente');
  toast('Atualizando…'); buzz();
  try { // limpa a cópia guardada no aparelho e baixa tudo de novo; as leituras não são tocadas
    for (const r of await navigator.serviceWorker?.getRegistrations?.() ?? []) await r.unregister();
    for (const k of await caches.keys()) if (k.startsWith('pluvio-')) await caches.delete(k);
    await Promise.all(['./', 'index.html', 'styles.css', 'app.js', 'coletas.js', 'sw.js', 'manifest.webmanifest'].map(f => fetch(f, { cache: 'reload' }).catch(() => {})));
  } catch {}
  location.reload();
}
let lastCheck = 0;
const checkUpdate = async () => { if (Date.now() - lastCheck < 3e5 || !navigator.onLine) return; lastCheck = Date.now(); setUpdate(await remoteVersion()); };

/* ---------- efeitos leves ---------- */
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const TABS = ['home', 'history', 'more'];
function countUp(el) { // o número "sobe" até o valor
  const to = parseFloat(el.dataset.count), int = el.dataset.int, node = el.firstChild, t0 = performance.now();
  if (!isFinite(to) || node?.nodeType !== 3) return;
  const show = v => int ? String(Math.round(v)) : fmt(v);
  node.nodeValue = show(0);
  const step = now => { const k = Math.min(1, (now - t0) / 750); node.nodeValue = show(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); else node.nodeValue = show(to); };
  requestAnimationFrame(step);
}
function render({ slide = 0, still = false } = {}) {
  $$('#tabbar [data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === ui.tab); b.classList.toggle('dot', b.dataset.tab === 'more' && !!ui.update); });
  const v = $('#view'), fx = motionOK() && !still;
  v.classList.toggle('still', !fx);
  v.innerHTML = ({ home: viewHome, history: viewHistory, more: viewMore })[ui.tab]();
  if (fx) {
    $$('[data-count]', v).forEach(countUp);
    if (slide) v.animate([{ opacity: 0, transform: `translateX(${slide * 22}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
function goTab(t) {
  if (t === ui.tab) return;
  const slide = TABS.indexOf(t) > TABS.indexOf(ui.tab) ? 1 : -1, hasLayer = layers.some(l => l.type === 'tab');
  ui.tab = t; render({ slide }); window.scrollTo(0, 0);
  if (t === 'home') { if (hasLayer) closeTop(); }
  else if (!hasLayer) pushLayer('tab', () => { if (ui.tab !== 'home') { ui.tab = 'home'; render({ slide: -1 }); window.scrollTo(0, 0); } });
}
function closePad() { if (layers.at(-1)?.type === 'pad') closeTop(); else { L.sel = null; drawLaunch(); } }

/* ---------- gráfico de barras ---------- */
function barChart(items) { // [{label, v, tick}]
  const W = 320, H = 120, n = items.length, bw = W / n, max = Math.max(...items.map(i => i.v), 1), top = 16, base = H - 20;
  const bars = items.map((it, i) => {
    const h = it.v / max * (base - top), w = Math.min(bw * 0.62, 22), x = i * bw + (bw - w) / 2;
    return (it.v > 0 ? `<rect style="animation-delay:${Math.min(i * 22, 500)}ms" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h, 1.500).toFixed(1)}" rx="${Math.min(w / 2, 3)}"><title>${it.label}: ${fmt(it.v)} mm</title></rect>`
      : `<rect class="z" style="animation-delay:${Math.min(i * 22, 500)}ms" x="${(x + w / 2 - 1).toFixed(1)}" y="${base - 2}" width="2" height="2" rx="1"/>`)
      + (it.tick ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${it.tick}</text>` : '')
      + (n <= 12 && it.v > 0 ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${(base - h - 4).toFixed(1)}" text-anchor="middle">${fmt(it.v)}</text>` : '');
  }).join('');
  return `<div class="panel chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chuva por dia"><line x1="0" x2="${W}" y1="${base + .500}" y2="${base + .500}"/>${bars}</svg></div>`;
}
function seriesFor(days, p) {
  const { from, to } = p === 'd1' ? range('d7') : range(p), n = diffDays(from, to) + 1;
  if (n <= 31) return Array.from({ length: n }, (_, i) => { const d = addDays(from, i); return { label: brShort(d), v: days[d] || 0, tick: n <= 8 ? brShort(d) : (i % 7 === 0 || i === n - 1) && !(i % 7 && n - 1 - i < 5 && i !== n - 1) ? brShort(d) : (i === n - 1 ? brShort(d) : '') }; });
  const months = {};
  for (let d = from; d <= to; d = addDays(d, 1)) months[d.slice(0, 7)] = (months[d.slice(0, 7)] || 0) + (days[d] || 0);
  return Object.entries(months).map(([m, v]) => { const l = toDate(m + '-01').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); return { label: l, v, tick: l }; });
}

/* ---------- painel ---------- */
function viewHome() {
  const s = stats(), t = today();
  const doneToday = GAUGES.filter(g => gReading(g, t)).length;
  const cta = `<button class="pill" data-act="launch">${I.plus}Lançar chuva${doneToday ? ` <small>· hoje ${doneToday} de ${GAUGES.length}</small>` : ' de hoje'}</button>`;
  if (!readings().length) return head('Painel') + `<div class="empty"><h3>Nenhuma chuva lançada</h3><p>Toque no botão, escolha o pluviômetro e digite quantos milímetros choveu.</p></div>${cta}`;
  const top = s.granked[0], list = ui.allRank ? s.granked : s.granked.slice(0, 5);
  const rank = list.map((r, i) => `
    <button class="row" data-act="field" data-id="${r.g.id}">
      <span class="gnum sm">${r.g.num}</span>
      <div class="grow"><div class="t tw">${esc(r.g.cover)}</div><div class="bar"><i style="width:${s.gmax ? r.mm / s.gmax * 100 : 0}%;--i:${i}"></i></div></div>
      <div class="mm"><b>${r.n ? fmt(r.mm) : '–'}<small>mm</small></b>${r.n ? delta(r.mm, s.mean) : '<span>sem leitura</span>'}</div>
    </button>`).join('');
  return head('Painel', shareBtn) + chips(ui.period) + monthRow(ui.period, 'period', 'year', ui.year) + `
    <div class="hero"><div class="k">Chuva acumulada na fazenda</div>
      <div class="big" data-count="${s.mean}">${fmt(s.mean)}<small>mm</small></div><div class="sub">${periodLabel(ui.period)} · ${periodText()} · média dos talhões</div></div>
    ${cta}
    <div class="kpis">
      <div class="kpi"><span>Talhões com chuva</span><b data-count="${Math.round(s.rained / FIELDS.length * 100)}" data-int="1">${Math.round(s.rained / FIELDS.length * 100)}<small>%</small></b><em>${s.rained} de ${FIELDS.length} talhões</em></div>
      <div class="kpi"><span>Dias com chuva</span><b data-count="${s.rainDays}" data-int="1">${s.rainDays}<small>${s.rainDays === 1 ? 'dia' : 'dias'}</small></b><em>${periodLabel(ui.period)}</em></div>
      <div class="kpi"><span>Mais choveu</span><b${top.mm > 0 ? ` data-count="${top.mm}"` : ''}>${top.mm > 0 ? fmt(top.mm) : '–'}<small>mm</small></b><em>${top.mm > 0 ? `${top.g.num} · ${esc(top.g.cover)}` : 'Sem chuva no período'}</em></div>
      <div class="kpi"><span>Menos choveu</span><b${s.glow ? ` data-count="${s.glow.mm}"` : ''}>${s.glow ? fmt(s.glow.mm) : '–'}<small>mm</small></b><em>${s.glow ? `${s.glow.g.num} · ${esc(s.glow.g.cover)}` : 'Sem leituras'}</em></div>
    </div>
    <div class="sect"><h2>Chuva por dia</h2><span>${ui.period === 'd1' ? 'últimos 7 dias' : ui.period === 'safra' && diffDays(s.from, s.to) > 30 ? 'por mês' : 'mm'}</span></div>
    ${barChart(seriesFor(s.farm, ui.period))}
    <div class="sect"><h2>Onde mais choveu</h2><button data-act="allrank">${ui.allRank ? 'Mostrar menos' : `Ver os ${GAUGES.length}`}</button></div>
    <div class="panel">${rank}</div>`;
}

/* ---------- detalhe do pluviômetro ---------- */
function openGauge(id) {
  const g = GAUGE[id], days = gaugeDays(g, index()), t = today();
  buzz();
  const tot = PERIODS.map(([p, l]) => { const r = range(p); return `<div><b>${fmt(sumRange(days, r.from, r.to))}</b><span>${l}</span></div>`; }).join('');
  const rainDays = Object.keys(days).filter(d => days[d] > 0).sort(), last = rainDays.at(-1), sr = range('safra');
  const season = Object.entries(days).filter(([d]) => d >= sr.from && d <= sr.to);
  const best = season.reduce((m, e) => e[1] > m[1] ? e : m, ['', 0]);
  const s = stats('safra'), pos = s.granked.findIndex(r => r.g.id === id) + 1;
  openSheet(nav(`Pluviômetro ${g.num}`, esc(g.cover)) + `<div class="body">
    <div class="panel"><div class="grid4">${tot}</div></div>
    <div class="sect"><h2>Últimos 30 dias</h2><span>mm por dia</span></div>
    ${barChart(seriesFor(days, 'd30'))}
    <div class="sect"><h2>Na safra</h2><span>desde ${brShort(sr.from)}</span></div>
    <div class="panel">
      <div class="row"><div class="grow t">Posição entre os pluviômetros</div><div class="v">${pos}º de ${GAUGES.length}</div></div>
      <div class="row"><div class="grow t">Dias com chuva</div><div class="v">${season.filter(e => e[1] > 0).length}</div></div>
      <div class="row"><div class="grow t">Maior chuva em um dia</div><div class="v">${best[1] ? `${fmt(best[1])} mm · ${brShort(best[0])}` : '–'}</div></div>
      <div class="row"><div class="grow t">Última chuva</div><div class="v">${last ? `${dayName(last)}${diffDays(last, t) > 1 ? ` · há ${diffDays(last, t)} dias` : ''}` : '–'}</div></div>
    </div>
    <div class="stack"><button class="pill orange" data-act="launch-field" data-id="${id}">${I.plus}Lançar chuva neste pluviômetro</button></div>
  </div>`);
}

/* ---------- lançar chuva ---------- */
const L = { date: today(), sel: null, buf: '', fresh: true };
const gReading = (g, date) => { for (const id of g.members) { const r = getReading(id, date); if (r) return r; } return null; }; // leitura do pluviômetro no dia
const putGauge = (g, date, mm) => g.members.forEach(id => putReading(id, date, mm));
function openLaunch(date = today(), fid = null) {
  if (!db.settings.user) return askUser(() => openLaunch(date, fid));
  Object.assign(L, { date, sel: null });
  const w = openSheet('<div id="launch" style="display:contents"></div>', { full: true });
  w.onclose = render;
  fid ? pick(fid) : drawLaunch();
}
function drawLaunch() {
  const el = $('#launch'); if (!el) return;
  if (L.sel) return drawPad(el);
  const t = today(), y = addDays(t, -1), other = L.date !== t && L.date !== y;
  const done = GAUGES.filter(g => gReading(g, L.date)).length;
  el.innerHTML = nav('Lançar chuva', esc(db.settings.user)) + `<div class="body">
    <div class="chips" style="margin-bottom:18px">
      <button data-act="ldate" data-id="${t}" class="${L.date === t ? 'on' : ''}">Hoje</button>
      <button data-act="ldate" data-id="${y}" class="${L.date === y ? 'on' : ''}">Ontem</button>
      <label class="${other ? 'on' : ''}">${other ? br(L.date) : 'Outra data'}<input type="date" id="ldate" max="${t}" value="${L.date}" style="position:absolute;opacity:0;width:1px;height:1px" aria-label="Escolher outra data"></label>
    </div>
    <p class="hint">Toque no pluviômetro e digite quantos milímetros choveu.</p>
    <div class="panel">${GAUGES.map(g => { const r = gReading(g, L.date); return `<button class="row gauge ${r ? 'ok' : ''}" data-act="pick" data-id="${g.id}" aria-label="Pluviômetro ${g.num}, ${esc(g.cover)}${r ? `, ${fmt(r.mm)} milímetros` : ', sem leitura'}"><span class="gnum">${g.num}</span><div class="grow"><div class="t tw">${esc(g.cover)}</div></div><b class="gval">${r ? fmt(r.mm) : '–'}<small>mm</small></b></button>`; }).join('')}</div>
    <div class="prog"><span>${done} de ${GAUGES.length} lançados</span><i><u style="width:${done / GAUGES.length * 100}%"></u></i></div>
    <div class="stack" style="margin-top:0">
      ${done < GAUGES.length ? `<button class="pill ghost" data-act="zero-rest">Marcar 0 mm nos ${GAUGES.length - done} restantes</button>` : ''}
      <button class="pill" data-act="close">Concluir</button>
    </div></div>`;
  $('#ldate', el).addEventListener('change', e => { if (e.target.value && e.target.value <= today()) { L.date = e.target.value; drawLaunch(); } });
  $('label', el).addEventListener('click', () => $('#ldate', el).showPicker?.());
}
function pick(gid) {
  const r = gReading(GAUGE[gid], L.date); Object.assign(L, { sel: gid, buf: r ? String(r.mm).replace('.', ',') : '', fresh: true });
  if (layers.at(-1)?.type !== 'pad') pushLayer('pad', () => { L.sel = null; drawLaunch(); });
  drawLaunch();
}
function drawPad(el) {
  const g = GAUGE[L.sel], r = gReading(g, L.date);
  el.innerHTML = `<div class="nav"><button class="ibtn" data-act="pad-back" aria-label="Voltar à lista de pluviômetros">${I.back}</button>
      <b>${esc(g.cover)}<small>Pluviômetro ${g.num} · ${dayName(L.date)} · ${br(L.date)}</small></b>
      <button class="ibtn" data-act="pad-next" aria-label="Próximo pluviômetro">${I.fwd}</button></div>
    <div class="pad">
      <div class="disp"><div class="was">${r ? `Lançado: ${fmt(r.mm)} mm · ${esc(r.user || '')}` : 'Sem leitura neste dia'}</div>
        <div class="n ${L.buf ? '' : 'dim'}" id="disp" aria-live="polite">${L.buf || '0'}<small>mm</small></div></div>
      <div class="keys">${['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0'].map(k => `<button data-act="key" data-id="${k}">${k}</button>`).join('')}
        <button class="l" data-act="key" data-id="del" aria-label="Apagar dígito">${I.del}</button></div>
      <button class="pill orange" data-act="pad-save">Salvar e ir ao próximo</button>
      ${r ? '<button class="skip" data-act="pad-clear">Apagar esta leitura</button>' : '<button class="skip" data-act="pad-next">Pular este pluviômetro</button>'}
    </div>`;
}
function key(k) {
  if (k === 'del') { L.buf = L.fresh ? '' : L.buf.slice(0, -1); }
  else {
    if (L.fresh) L.buf = '';
    if (k === ',') { if (L.buf.includes(',')) return; L.buf = (L.buf || '0') + ','; }
    else {
      const [i, d] = L.buf.split(',');
      if (d !== undefined ? d.length >= 1 : i.length >= 3) return;
      L.buf = L.buf === '0' ? k : L.buf + k;
    }
  }
  L.fresh = false; buzz();
  const d = $('#disp'); d.firstChild.textContent = L.buf || '0'; d.classList.toggle('dim', !L.buf);
}
function putReading(fid, date, mm) {
  const id = fid + '|' + date, i = db.readings.findIndex(r => r.id === id);
  const r = { id, fieldId: fid, date, mm, user: db.settings.user, updatedAt: Date.now(), deleted: false };
  i >= 0 ? db.readings[i] = r : db.readings.push(r);
}
function nextField(onlyEmpty) {
  const i = GAUGES.findIndex(g => g.id === L.sel);
  for (let k = 1; k <= GAUGES.length; k++) {
    const g = GAUGES[(i + k) % GAUGES.length];
    if (!onlyEmpty) return g.id;
    if (!gReading(g, L.date)) return g.id;
  }
  return null;
}
function padSave() {
  if (!L.buf) return toast('Digite os milímetros ou toque em Pular');
  const mm = parseFloat(L.buf.replace(',', '.'));
  putGauge(GAUGE[L.sel], L.date, mm); save(); buzz();
  const nx = nextField(true);
  if (nx) { toast(`Pluviômetro ${GAUGE[L.sel].num}: ${fmt(mm)} mm`); pick(nx); }
  else { closePad(); toast('Todos os pluviômetros lançados'); }
}

/* ---------- histórico ---------- */
function viewHistory() {
  const by = {};
  for (const r of readings()) (by[r.date] ??= []).push(r);
  let dates = Object.keys(by).sort().reverse();
  const h = head('Histórico', shareBtn);
  if (!dates.length) return h + `<div class="empty"><h3>Sem lançamentos</h3><p>Os dias lançados aparecem aqui. Toque em um dia para conferir ou corrigir.</p></div><button class="pill" data-act="launch">${I.plus}Lançar chuva</button>`;
  const key = ui.hist;
  const filt = `<div class="chips">${[['all', 'Tudo'], ['d1', 'Hoje']].map(([id, l]) => `<button data-act="hist" data-id="${id}" class="${id === key ? 'on' : ''}">${l}</button>`).join('')}</div>` + monthRow(key, 'hist', 'hyear', ui.hyear);
  if (key === 'd1') dates = dates.filter(d => d === today()); else if (isMonth(key)) dates = dates.filter(d => d.startsWith(key.slice(1)));
  if (!dates.length) return h + filt + `<div class="empty"><h3>Nenhum lançamento</h3><p>${key === 'd1' ? 'Hoje ainda não foi lançado.' : `Sem leituras em ${periodLabel(key)}.`}</p>${key === 'd1' ? `<button class="pill" data-act="launch">${I.plus}Lançar chuva de hoje</button>` : ''}</div>`;
  return h + filt + `<div class="panel">${dates.slice(0, 400).map(d => {
    const rs = by[d], mean = rs.reduce((a, r) => a + r.mm, 0) / rs.length;
    const gs = GAUGES.map(g => { const v = g.members.map(id => rs.find(r => r.fieldId === id)?.mm).filter(x => x != null); return { g, mm: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }; }).filter(x => x.mm != null);
    const top = gs.reduce((m, x) => x.mm > m.mm ? x : m);
    return `<button class="row" data-act="day" data-id="${d}"><div class="grow"><div class="t">${dayName(d)} · ${brShort(d)}</div>
      <div class="s">${gs.length} ${gs.length === 1 ? 'pluviômetro' : 'pluviômetros'}${top.mm > 0 ? ` · maior: ${top.g.num}, ${fmt(top.mm)} mm` : ' · sem chuva'}</div></div>
      <div class="mm"><b>${fmt(mean)}<small>mm</small></b></div>${I.chev}</button>`;
  }).join('')}</div><p class="note">Média da fazenda em cada dia. Toque em um dia para ver e corrigir os pluviômetros.</p>`;
}

/* ---------- mais ---------- */
function viewMore() {
  const s = db.settings;
  return head('Mais') + `
    <div class="panel">
      <button class="row" data-act="update"${ui.busy ? ' disabled' : ''}><div class="grow"><div class="t">${ui.update ? 'Atualizar o app' : 'Verificar atualização'}</div><div class="s${ui.update ? ' up' : ''}">${ui.busy ? 'Verificando…' : ui.update ? 'Nova versão disponível. Toque aqui' : `Versão ${APP_VERSION}. Toque para ver se há novidade`}</div></div>${ui.update ? '<span class="badge">Novo</span>' : I.chev}</button>
      <button class="row" data-act="share"><div class="grow"><div class="t">Enviar relatório</div><div class="s">WhatsApp, PDF ou Excel</div></div>${I.chev}</button>
      <button class="row" data-act="backup"><div class="grow"><div class="t">Fazer backup</div><div class="s">${s.lastBackup ? 'Último: ' + new Date(s.lastBackup).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Salva todas as leituras em um arquivo'}</div></div>${I.chev}</button>
      <button class="row" data-act="restore"><div class="grow"><div class="t">Importar backup</div><div class="s">Junta as leituras de outro celular, sem duplicar</div></div>${I.chev}</button>
    </div>
    <div class="sect"><h2>Fazenda</h2><span>${GAUGES.length} pluviômetros · ${FIELDS.length} talhões</span></div>
    <div class="panel">
      <div class="row"><label class="t" for="sfarm">Nome</label><input id="sfarm" data-set="farm" value="${esc(s.farm)}" maxlength="40" placeholder="Nome da fazenda"></div>
      <div class="row"><label class="t" for="suser">Quem lança</label><input id="suser" data-set="user" value="${esc(s.user)}" maxlength="24" placeholder="Seu nome"></div>
      <div class="row"><label class="grow t" for="sseason">Início da safra</label><input type="date" id="sseason" data-set="season" value="${s.season}" max="${today()}"></div>
    </div>
    <p class="note">As coletas da planilha (safras 2024/25 e 2026/27, até ${window.COLETAS ? brShort(Object.keys(window.COLETAS.days).at(-1)) : ''}) já vêm no app. As novas leituras ficam neste celular. Para juntar com os outros, um faz o backup, envia o arquivo e o outro importa.</p>
    <div class="sect"></div>
    <div class="panel"><button class="row red" data-act="wipe"><div class="grow t">Apagar todas as leituras</div></button></div>
    <p class="note">Pluviômetro · versão ${APP_VERSION}</p>`;
}
function askUser(then) {
  openSheet(nav('Bem-vindo') + `<div class="body">
    <p class="hint">Como você se chama? Seu nome fica gravado nas leituras que você lançar.</p>
    <div class="panel"><div class="row"><input id="uname" style="text-align:left" placeholder="Seu nome" maxlength="24" autocomplete="given-name"></div></div>
    <div class="stack"><button class="pill" data-act="save-user">Continuar</button></div></div>`, { init: w => { w.then = then; setTimeout(() => $('#uname', w).focus(), 350); } });
}

/* ---------- relatórios ---------- */
function openShare() {
  let p = ui.period, y = isMonth(p) ? +p.slice(1, 5) : ui.year;
  const body = () => `${chips(p, 'share-period')}${monthRow(p, 'share-period', 'share-year', y)}<p class="hint" style="margin-top:-6px">${periodLabel(p)} · ${periodText(p)}</p>
    <div class="stack" style="margin-top:0">
      <button class="pill wa" data-act="wa">Enviar no WhatsApp</button>
      <button class="pill" data-act="pdf">Salvar em PDF</button>
      <button class="pill" data-act="xlsx">Exportar para Excel</button>
      <button class="pill ghost" data-act="csv">Lista simples (CSV)</button>
    </div>
    <p class="note">No Excel, a aba "Filtro por mês" tem a seta de filtro nas colunas Data e Mês, com os 12 meses e a opção "Hoje".</p>`;
  openSheet(nav('Relatório') + `<div class="body" id="sharebody">${body()}</div>`, { init: w => { w.period = () => p; w.setPeriod = v => { p = v; if (isMonth(v)) y = +v.slice(1, 5); $('#sharebody', w).innerHTML = body(); }; w.setYear = d => { y = clampYear(y + d); if (isMonth(p)) p = monthKey(y, +p.slice(6, 8) - 1); $('#sharebody', w).innerHTML = body(); }; } });
}
const sharePeriod = () => sheets.at(-1)?.period?.() || ui.period;
function waText(p) {
  const s = stats(p);
  const L = [`🌧️ *Chuva · ${db.settings.farm}*`, `${periodLabel(p)}: ${periodText(p)}`, '',
    `*Média da fazenda:* ${fmt(s.mean)} mm`, `*Talhões com chuva:* ${s.rained} de ${FIELDS.length} (${Math.round(s.rained / FIELDS.length * 100)}%)`, '', '*Chuva por pluviômetro*'];
  s.grows.filter(r => r.n).forEach(r => L.push(`${r.g.num} - ${r.g.cover}: ${fmt(r.mm)} mm`));
  const none = s.grows.filter(r => !r.n);
  if (none.length) L.push('', `Sem leitura: ${none.map(r => r.g.num).join(', ')}`);
  if (db.settings.user) L.push('', `_Enviado por ${db.settings.user}_`);
  return L.join('\n');
}
async function deliver(blob, name, title) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
async function makePdf(p) {
  if (!window.jspdf) { await loadScript('vendor/jspdf.umd.min.js'); await loadScript('vendor/jspdf.plugin.autotable.min.js'); }
  const s = stats(p), doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), gray = [110, 110, 110];
  doc.setFillColor(0).rect(0, 0, 210, 34, 'F');
  doc.setFont('helvetica', 'normal').setFontSize(22).setTextColor(255).text('Relatório de chuva', 14, 18);
  doc.setFontSize(10.500).setTextColor(190).text(`${db.settings.farm}  ·  ${periodLabel(p)}: ${periodText(p)}`, 14, 26);
  const box = (x, label, value) => { doc.setFontSize(9).setTextColor(...gray).text(label, x, 44); doc.setFontSize(17).setTextColor(0).text(value, x, 52); };
  box(14, 'Média da fazenda', `${fmt(s.mean)} mm`);
  box(64, 'Talhões com chuva', `${s.rained} de ${FIELDS.length}`);
  box(114, 'Dias com chuva', String(s.rainDays));
  box(152, 'Mais choveu', s.max > 0 ? `${short(s.ranked[0].f.name)} · ${fmt(s.max)} mm` : '-');
  const table = (startY, title, headRow, body, columnStyles) => {
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(0).text(title, 14, startY);
    doc.autoTable({ startY: startY + 3, head: [headRow], body, theme: 'striped', margin: { left: 14, right: 14 },
      styles: { font: 'helvetica', fontSize: 9.500, cellPadding: 2.200 }, headStyles: { fillColor: [0, 0, 0], textColor: 255 }, alternateRowStyles: { fillColor: [245, 245, 245] }, columnStyles });
    return doc.lastAutoTable.finalY;
  };
  const num = { halign: 'right' };
  let y = table(64, 'Chuva por talhão', ['Pluv.', 'Talhão', 'Chuva (mm)', 'Comparado à média', 'Dias lidos'],
    s.ranked.map(r => [GAUGE_OF[r.f.id].num, r.f.name, r.n ? fmt(r.mm) : '-', r.n && s.mean > 0 ? `${r.mm >= s.mean ? '+' : ''}${Math.round((r.mm / s.mean - 1) * 100)}%` : '-', r.n]),
    { 0: { cellWidth: 16 }, 2: { ...num, fontStyle: 'bold' }, 3: num, 4: num });
  const dates = [...new Set(readings().filter(r => r.date >= s.from && r.date <= s.to).map(r => r.date))].sort().reverse();
  if (dates.length && dates.length <= 40) {
    doc.addPage('a4', 'landscape');
    const cols = FIELDS.map(f => short(f.name));
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(0).text('Leituras por dia (mm)', 10, 14);
    doc.autoTable({ startY: 17, head: [['Data', ...cols, 'Média']], body: dates.map(d => [brShort(d), ...FIELDS.map(f => { const v = s.idx[f.id]?.[d]; return v == null ? '' : fmt(v); }), fmt(s.farm[d])]),
      theme: 'grid', margin: { left: 10, right: 10 }, styles: { font: 'helvetica', fontSize: 6, cellPadding: .900, halign: 'right', lineColor: 225, lineWidth: .100, overflow: 'visible' },
      headStyles: { fillColor: [0, 0, 0], textColor: 255, halign: 'right' }, columnStyles: { 0: { halign: 'left', fontStyle: 'bold' }, [cols.length + 1]: { fontStyle: 'bold' } } });
  }
  const n = doc.getNumberOfPages(), stamp = `Gerado em ${new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}${db.settings.user ? ' por ' + db.settings.user : ''}`;
  for (let i = 1; i <= n; i++) { doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(...gray); const ph = doc.internal.pageSize.getHeight(), pw = doc.internal.pageSize.getWidth(); doc.text(stamp, 14, ph - 7); doc.text(`${i} / ${n}`, pw - 14, ph - 7, { align: 'right' }); }
  return doc.output('blob');
}
function makeCsv(p) {
  const { from, to } = range(p), q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Data', 'Pluviômetro', 'Chuva (mm)', 'Quem lançou']];
  readings().filter(r => r.date >= from && r.date <= to).sort((a, b) => a.date.localeCompare(b.date) || FIELDS.indexOf(FIELD[a.fieldId]) - FIELDS.indexOf(FIELD[b.fieldId]))
    .forEach(r => rows.push([br(r.date), FIELD[r.fieldId].name, String(r.mm).replace('.', ','), r.user]));
  return new Blob(['﻿' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' });
}
/* Excel (.xlsx) gerado no próprio aparelho, sem biblioteca: linhas = pluviômetros, colunas = datas, primeira linha e duas primeiras colunas congeladas. */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function deflateRaw(bytes) { // comprime quando o aparelho sabe; senão guarda sem compressão
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; }
}
async function zip(files, type) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name), raw = enc.encode(f.data), crc = crc32(raw), z = await deflateRaw(raw), method = z && z.length < raw.length ? 8 : 0, data = method ? z : raw;
    const head = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(method), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(raw.length), ...u16(name.length), ...u16(0)]);
    parts.push(head, name, data);
    cen.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(method), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(raw.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    off += head.length + name.length + data.length;
  }
  const size = cen.reduce((a, b) => a + b.length, 0);
  parts.push(...cen, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(off), 0, 0]));
  return new Blob(parts, { type });
}
async function makeXlsx(p) {
  const s = stats(p);
  const dates = [...new Set(readings().filter(r => r.date >= s.from && r.date <= s.to).map(r => r.date))].sort();
  if (!dates.length) return null;
  const col = i => { let n = i + 1, c = ''; while (n) { c = String.fromCharCode(65 + (n - 1) % 26) + c; n = Math.floor((n - 1) / 26); } return c; };
  const x = v => String(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const r1 = v => Math.round(v * 10) / 10;
  const txt = (r, c, v, st) => `<c r="${col(c)}${r}" s="${st}" t="inlineStr"><is><t>${x(v)}</t></is></c>`;
  const num = (r, c, v, st) => `<c r="${col(c)}${r}" s="${st}"><v>${v}</v></c>`;
  const blank = (r, c, st) => `<c r="${col(c)}${r}" s="${st}"/>`; // célula vazia mantém a cor da linha zebrada
  // estilos: 1 cabeçalho | 2-4 linha clara (valor, nome, acumulado) | 5-7 linha cinza | 8-9 rodapé (nome, valor)
  const rows = [`<row r="1" ht="24" customHeight="1">${txt(1, 0, 'Pluviômetro', 1)}${txt(1, 1, 'Acum. (mm)', 1)}${dates.map((d, i) => txt(1, i + 2, brShort(d), 1)).join('')}</row>`];
  s.rows.forEach((r, k) => {
    const n = k + 2, z = k % 2, stVal = z ? 5 : 2, stName = z ? 6 : 3, stAcc = z ? 7 : 4;
    rows.push(`<row r="${n}">${txt(n, 0, r.f.name, stName)}${r.n ? num(n, 1, r1(r.mm), stAcc) : blank(n, 1, stAcc)}${dates.map((d, i) => { const v = s.idx[r.f.id]?.[d]; return v == null ? blank(n, i + 2, stVal) : num(n, i + 2, v, stVal); }).join('')}</row>`);
  });
  const f = s.rows.length + 2;
  rows.push(`<row r="${f}" ht="20" customHeight="1">${txt(f, 0, 'Média da fazenda', 8)}${num(f, 1, r1(s.mean), 9)}${dates.map((d, i) => num(f, i + 2, r1(s.farm[d] ?? 0), 9)).join('')}</row>`);
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  // Congelados: linha 1 (datas) e colunas A e B (nome e acumulado). Colunas estreitas para o painel fixo caber na tela do celular.
  const sheet = `${head}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0" tabSelected="1" showGridLines="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="C1" sqref="C1"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="17" customWidth="1"/><col min="2" max="2" width="11.5" customWidth="1"/><col min="3" max="${dates.length + 2}" width="8.5" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
  // 2ª aba: todas as leituras em lista, com filtro do Excel. A data é uma data de verdade: o Excel agrupa por ano, mês e dia e oferece "Hoje".
  const serial = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5);
  const list = readings().slice().sort((a, b) => b.date.localeCompare(a.date) || FIELDS.indexOf(FIELD[a.fieldId]) - FIELDS.indexOf(FIELD[b.fieldId]));
  const rows2 = [`<row r="1" ht="24" customHeight="1">${['Data', 'Ano', 'Mês', 'Dia', 'Pluviômetro', 'Talhão', 'Chuva (mm)', 'Lançado por'].map((h, i) => txt(1, i, h, 1)).join('')}</row>`];
  list.forEach((r, k) => { // estilos: 10-15 = data, centro e esquerda (claro/cinza); 2 e 5 = número
    const n = k + 2, z = k % 2, d = r.date, m = +d.slice(5, 7), sD = z ? 11 : 10, sC = z ? 13 : 12, sL = z ? 15 : 14;
    rows2.push(`<row r="${n}">${num(n, 0, serial(d), sD)}${num(n, 1, +d.slice(0, 4), sC)}${txt(n, 2, `${String(m).padStart(2, '0')} - ${MESES[m - 1]}`, sL)}${num(n, 3, +d.slice(8), sC)}${txt(n, 4, GAUGE_OF[r.fieldId].num, sC)}${txt(n, 5, FIELD[r.fieldId].name, sL)}${num(n, 6, r.mm, z ? 5 : 2)}${r.user ? txt(n, 7, r.user, sL) : blank(n, 7, sL)}</row>`);
  });
  const last = list.length + 1, widths = [13, 7, 15, 6, 13, 17, 12, 14];
  const sheet2 = `${head}<worksheet ${ns}><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="B1" sqref="B1"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/><selection pane="bottomRight" activeCell="B2" sqref="B2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows2.join('')}</sheetData><autoFilter ref="A1:H${last}"/></worksheet>`;
  const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  const xf = (font, fl, h, nf = 0) => `<xf numFmtId="${nf}" fontId="${font}" fillId="${fl}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="${nf ? 1 : 0}" applyAlignment="1"><alignment horizontal="${h}" vertical="center"/></xf>`;
  const styles = `${head}<styleSheet ${ns}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>`
    + `<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('FF000000')}${fill('FFFFFFFF')}${fill('FFE3E3E3')}${fill('FFBDBDBD')}</fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCFCFCF"/></left><right style="thin"><color rgb="FFCFCFCF"/></right><top style="thin"><color rgb="FFCFCFCF"/></top><bottom style="thin"><color rgb="FFCFCFCF"/></bottom><diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="16"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(2, 2, 'center')}${xf(0, 3, 'right')}${xf(1, 3, 'left')}${xf(1, 3, 'right')}${xf(0, 4, 'right')}${xf(1, 4, 'left')}${xf(1, 4, 'right')}${xf(1, 5, 'left')}${xf(1, 5, 'right')}${xf(0, 3, 'center', 164)}${xf(0, 4, 'center', 164)}${xf(0, 3, 'center')}${xf(0, 4, 'center')}${xf(0, 3, 'left')}${xf(0, 4, 'left')}</cellXfs>`
    + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return await zip([
    { name: '[Content_Types].xml', data: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${head}<workbook ${ns} xmlns:r="${rel}"><sheets><sheet name="Chuva" sheetId="1" r:id="rId1"/><sheet name="Filtro por mês" sheetId="2" r:id="rId3"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">'Filtro por mês'!$A$1:$H$${last}</definedName></definedNames></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2 },
  ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
const fileStamp = p => { const r = range(p); return `${r.from}_a_${r.to}`; };

/* ---------- backup ---------- */
async function backup() {
  const blob = new Blob([JSON.stringify({ app: 'pluviometro', version: 2, exportedAt: new Date().toISOString(), by: db.settings.user, ...db })], { type: 'application/json' });
  if (await deliver(blob, `backup-chuva-${today()}.json`, 'Backup de chuva')) { db.settings.lastBackup = Date.now(); save(); render(); toast('Backup gerado'); }
}
function restore(text) {
  let d; try { d = JSON.parse(text); } catch { return toast('Arquivo inválido'); }
  if (d?.app !== 'pluviometro' || d.version !== 2 || !Array.isArray(d.readings)) return toast('Este arquivo não é um backup deste app');
  if (!d.readings.every(r => r.id && r.fieldId && /^\d{4}-\d\d-\d\d$/.test(r.date) && typeof r.mm === 'number')) return toast('Backup corrompido');
  let n = 0; const map = new Map(db.readings.map(r => [r.id, r]));
  for (const t of d.readings) { const m = map.get(t.id); if (!m || (t.updatedAt || 0) > (m.updatedAt || 0)) { map.set(t.id, t); if (!t.deleted) n++; } }
  db.readings = [...map.values()];
  save(); render(); toast(n ? `${n} ${n === 1 ? 'leitura importada' : 'leituras importadas'}` : 'Tudo já estava atualizado');
}

/* ---------- eventos ---------- */
const actions = {
  close: closeSheet,
  period: el => { ui.period = el.dataset.id; render(); },
  year: el => { ui.year = clampYear(ui.year + +el.dataset.id); if (isMonth(ui.period)) ui.period = monthKey(ui.year, +ui.period.slice(6, 8) - 1); render(); },
  hist: el => { ui.hist = el.dataset.id; if (isMonth(ui.hist)) ui.hyear = +ui.hist.slice(1, 5); render({ still: true }); },
  hyear: el => { ui.hyear = clampYear(ui.hyear + +el.dataset.id); if (isMonth(ui.hist)) ui.hist = monthKey(ui.hyear, +ui.hist.slice(6, 8) - 1); render({ still: true }); },
  'share-year': el => sheets.at(-1).setYear(+el.dataset.id),
  allrank: () => { ui.allRank = !ui.allRank; render({ still: true }); },
  launch: () => openLaunch(),
  'launch-field': el => { closeSheet(); openLaunch(today(), el.dataset.id); },
  day: el => openLaunch(el.dataset.id),
  field: el => openGauge(el.dataset.id),
  share: openShare,
  'share-period': el => sheets.at(-1).setPeriod(el.dataset.id),
  ldate: el => { L.date = el.dataset.id; drawLaunch(); },
  pick: el => pick(el.dataset.id),
  key: el => key(el.dataset.id),
  'pad-back': closePad,
  'pad-next': () => pick(nextField(false)),
  'pad-save': padSave,
  'pad-clear': () => {
    const g = GAUGE[L.sel], rs = g.members.map(id => getReading(id, L.date)).filter(Boolean);
    if (!rs.length || !confirm(`Apagar a leitura do pluviômetro ${g.num} em ${br(L.date)}?`)) return;
    rs.forEach(r => { r.deleted = true; r.updatedAt = Date.now(); }); save(); closePad(); toast('Leitura apagada');
  },
  'zero-rest': () => {
    const rest = GAUGES.filter(g => !gReading(g, L.date));
    if (!confirm(`Registrar 0 mm (sem chuva) em ${rest.length} ${rest.length === 1 ? 'pluviômetro' : 'pluviômetros'} em ${br(L.date)}?`)) return;
    rest.forEach(g => putGauge(g, L.date, 0)); save(); drawLaunch(); toast('Restantes marcados com 0 mm');
  },
  'save-user': (el, w) => {
    const n = $('#uname', w).value.trim(); if (!n) return toast('Informe seu nome');
    db.settings.user = n; save(); const then = w.then; closeSheet(); render(); then?.();
  },
  wa: () => { window.open('https://wa.me/?text=' + encodeURIComponent(waText(sharePeriod())), '_blank', 'noopener'); },
  pdf: async el => {
    const p = sharePeriod(); el.disabled = true; el.textContent = 'Gerando PDF…';
    try { await deliver(await makePdf(p), `chuva-${fileStamp(p)}.pdf`, 'Relatório de chuva'); }
    catch (e) { console.error(e); toast('Não foi possível gerar o PDF'); }
    el.disabled = false; el.textContent = 'Salvar em PDF';
  },
  xlsx: async () => { const p = sharePeriod(), b = await makeXlsx(p); if (!b) return toast('Não há leituras neste período'); deliver(b, `chuva-${fileStamp(p)}.xlsx`, 'Chuva (Excel)'); },
  csv: () => { const p = sharePeriod(); deliver(makeCsv(p), `chuva-${fileStamp(p)}.csv`, 'Leituras de chuva'); },
  backup,
  restore: () => $('#file').click(),
  update: updateApp,
  wipe: () => {
    const n = readings().length; if (!n) return toast('Não há leituras');
    if (!confirm(`Apagar as ${n} leituras deste celular? Faça um backup antes. Não dá para desfazer.`)) return;
    db.readings = []; save(); render(); toast('Leituras apagadas');
  },
};
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { goTab(tab.dataset.tab); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.classList.contains('back') && Date.now() - (el.parentNode.openedAt || 0) < 400) return; // ainda é o toque que abriu a folha
  actions[el.dataset.act]?.(el, el.closest('.wrap'));
});
document.addEventListener('change', e => {
  const k = e.target.dataset.set; if (!k) return;
  const v = e.target.value.trim();
  if (k === 'season' && !v) return;
  db.settings[k] = v; save();
});
document.addEventListener('keydown', e => {
  if (L.sel && $('#disp')) {
    if (/^[0-9]$/.test(e.key)) return key(e.key);
    if (e.key === ',' || e.key === '.') return key(',');
    if (e.key === 'Backspace') return key('del');
    if (e.key === 'Enter') return padSave();
  }
  if (e.key === 'Enter' && e.target.id === 'uname') return actions['save-user'](null, e.target.closest('.wrap'));
  if (e.key === 'Escape') closeSheet();
});
$('#file').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(await f.text()); });

render();
if (!db.settings.user) askUser();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded && !sheets.length) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}
navigator.storage?.persist?.();
setTimeout(checkUpdate, 4000); // avisa sozinho quando há versão nova
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
})();
