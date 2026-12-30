import { createClient } from './vendor/supabase.js';

const SUPABASE_URL = 'https://kwcjbinljxejtkeuudqd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_oTEYHVNp5lskVXoJ6_73HQ_ohc1DDsX';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- constants ---------- */
const STATUSES = ['Təhvilə hazır', 'Kuryerdə', 'Çatdırıldı', 'İmtina', 'Mal qayıdır', 'Qaytarıldı'];
// stored value → what is shown
const stLabel = (st) => st === 'Çatdırıldı' ? 'Təslim edildi' : st;
const PENDING = ['Təhvilə hazır', 'Kuryerdə'];
const VOID = ['İmtina', 'Mal qayıdır', 'Qaytarıldı'];
// Sold by hand (not through Birmarket): nothing is withheld and the money is in hand on the sale day.
const DIRECT_METHODS = ['Nağd', 'Kartla', 'Köçürmə'];
const isDirect = (s) => s && s.channel === 'direct';
const PACKAGES = ['Paket', 'Standart', 'KQT', 'KQT+'];
// Birmarket parcel classes: if any one limit is exceeded, the parcel moves to the bigger class.
const PKG_HINT = {
  Paket: 'Paket: 1 kq-a qədər, həcm 3,8 litrə qədər, ən uzun tərəf 35 sm-ə qədər',
  Standart: 'Standart: 1–30 kq, həcm 3,8–120 litr, ən uzun tərəf 35 sm – 1,2 m',
  KQT: 'KQT (iri): 30 kq-dan çox, həcm 120 litrdən çox və ya tərəf 1,2 m-dən uzun',
  'KQT+': 'KQT+ (çox iri): 60 kq-dan çox, həcm 460 litrdən çox, tərəf 1,2 m-dən uzun'
};
function pkgField(pkg) {
  const hint = h('div', { class: 'small muted' });
  const set = () => { hint.textContent = (PKG_HINT[pkg.value] || '') + '. Bir həddi keçsə, böyük tipə düşür.'; };
  pkg.addEventListener('change', set); set();
  return h('div', { class: 'field' }, h('label', null, 'Bağlama tipi'), pkg, hint);
}
const EXPENSE_TYPES = ['Reklam', 'Qablaşdırma', 'Çatdırılma', 'Nəqliyyat', 'İcarə və kommunal', 'Bank komissiyası', 'Vergi', 'Digər'];
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];
const DEFAULT_FEES = { 'Bank kartı': 1.5, 'Kredit': 1.5, 'Taksit 3 ay': 1.5, 'Taksit 6 ay': 4.0, 'Taksit 12 ay': 6.0, 'Taksit 18 ay': 8.2, 'Taksit 24 ay': 10.2 };
const DEFAULT_TIERS = [
  { min: 0, Paket: 0, Standart: 0, KQT: 0, 'KQT+': 0 },
  { min: 10, Paket: 1, Standart: 2, KQT: 7, 'KQT+': 12 },
  { min: 50, Paket: 2, Standart: 5, KQT: 11, 'KQT+': 15 }
];

/* ---------- state ---------- */
const savedView = (k) => { const v = localStorage.getItem(k); return ['list', '2', '3'].includes(v) ? v : 'list'; };
const S = {
  session: null, user: null, loading: true,
  settings: null, categories: [], products: [], sales: [], expenses: [], stockPurchases: [], shop: [],
  view: 'panel', period: 'month', customMonth: null,
  orderFilter: 'all', orderMonth: 'all', orderSearch: '',
  productSearch: '', productCat: 'all', showArchived: false, productView: savedView('productView'), orderView: savedView('orderView'), expenseView: savedView('expenseView'),
  installPrompt: null
};

/* ---------- theme ---------- */
const THEMES = [['auto', 'Avtomatik'], ['light', 'İşıqlı'], ['dark', 'Tünd']];
const ACCENTS = [['indigo', 'İndiqo', '#4f46e5'], ['teal', 'Firuzəyi', '#0f766e']];
function applyTheme(t = localStorage.getItem('theme') || 'auto') {
  const root = document.documentElement, accent = localStorage.getItem('accent') || 'teal';
  if (t === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
  if (accent === 'indigo') root.removeAttribute('data-accent'); else root.setAttribute('data-accent', accent);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0e0f14' : (ACCENTS.find((a) => a[0] === accent) || ACCENTS[0])[2]);
}
applyTheme();
function themeCard(bare) {
  const cur = localStorage.getItem('theme') || 'auto';
  return h('div', { class: 'card' + (bare ? '' : ' section') },
    h('div', { class: 'section-title' }, 'Rəng'),
    h('div', { class: 'theme-seg', role: 'group', 'aria-label': 'Rəng', style: 'margin-bottom:14px' }, ACCENTS.map(([id, l, col]) => {
      const on = (localStorage.getItem('accent') || 'teal') === id;
      return h('button', { class: on ? 'active' : '', 'aria-pressed': String(on), onclick: () => { localStorage.setItem('accent', id); applyTheme(); render(); } }, h('span', { class: 'accent-dot', style: 'background:' + col }), l);
    })),
    h('div', { class: 'section-title' }, 'Görünüş'),
    h('div', { class: 'theme-seg', role: 'group', 'aria-label': 'Görünüş' }, THEMES.map(([id, l]) =>
      h('button', { class: cur === id ? 'active' : '', 'aria-pressed': String(cur === id), onclick: () => { localStorage.setItem('theme', id); applyTheme(id); render(); } }, l))),
    h('div', { class: 'small muted', style: 'margin-top:8px' }, 'Avtomatik: telefonun və ya kompüterin gecə/gündüz rejiminə uyğun dəyişir.'));
}

/* ---------- price-drop notifications (Birmarket) ---------- */
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const watchCall = async (action, extra) => {
  const { data, error } = await sb.functions.invoke('price-watch', { body: { action, ...extra } });
  if (error) { let m = ''; try { m = (await error.context.json()).error; } catch { /* no details */ } throw new Error(m || 'Server cavab vermədi, bir az sonra yenidən yoxla'); }
  return data;
};
const pushSub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
async function pushOn() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Bildirişə icazə verilmədi. Telefonun ayarlarından bu tətbiq üçün bildirişi aç.');
  const { key } = await watchCall('key');
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  await watchCall('subscribe', { sub: sub.toJSON() });
}
async function pushOff() {
  const sub = await pushSub(); if (!sub) return;
  await watchCall('unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe();
}
// the phone may renew its address by itself: tell the server the current one on every start
async function pushSync() {
  try { if (PUSH_OK && Notification.permission === 'granted') { const sub = await pushSub(); if (sub) await watchCall('subscribe', { sub: sub.toJSON() }); } } catch { /* next start tries again */ }
}
function pushCard() {
  const body = h('div', null);
  const act = (fn, msg) => async (e) => { e.target.disabled = true; try { await fn(); toast(msg); } catch (x) { toast(errText(x)); } draw(); };
  const draw = async () => {
    if (!PUSH_OK) { body.replaceChildren(h('div', { class: 'small muted' }, 'Bu brauzerdə bildiriş işləmir. iPhone-da tətbiqi ana ekrana əlavə et və oradan aç.')); return; }
    const on = Notification.permission === 'granted' && !!(await pushSub().catch(() => null));
    body.replaceChildren(on
      ? h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: act(() => watchCall('test'), 'Sınaq göndərildi') }, 'Sınaq göndər'),
        h('button', { class: 'btn', onclick: act(pushOff, 'Bildirişlər söndürüldü') }, 'Söndür'))
      : h('button', { class: 'btn primary block', onclick: act(pushOn, 'Bildirişlər açıldı') }, 'Bildirişləri aç'));
  };
  const last = h('div', { class: 'small muted', style: 'margin-top:10px' });
  watchCall('status').then((s) => { if (s.at) last.textContent = `Son yoxlama: ${fmtDate(localISO(new Date(s.at)))} ${new Date(s.at).toTimeString().slice(0, 5)} · ${s.count ? s.count + ' mal' : 'Birmarket oxunmadı'}`; }).catch(() => {});
  draw();
  return h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Qiymət bildirişi'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 12px' }, 'Birmarketdə rəqib sənin malının qiymətini 1 qəpik belə endirsə, telefona bildiriş gəlir. Gündə 2 dəfə yoxlanır: 10:00 və 18:00.'),
    body, last);
}

/* ---------- helpers ---------- */
const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet-root');

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v; // only used with static icon SVG
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function money(n, opts = {}) {
  const v = Number(n) || 0;
  const neg = v < 0;
  const [i, d] = Math.abs(v).toFixed(opts.dec ?? 2).split('.');
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return (neg ? '−' : '') + ii + (d ? ',' + d : '') + '\u00a0₼';
}
const pct = (n) => (n == null || !isFinite(n)) ? '—' : (Math.round(n * 1000) / 10).toString().replace('.', ',').replace('-', '−') + '%';
const intf = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
function localISO(d = new Date()) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; }
function parseISO(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return localISO(d); }
function initials(name) { return (name || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '#'; }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
function errText(e) {
  const m = (e && (e.message || e.error_description || e.details || e.hint || e.code)) || (e && typeof e === 'object' ? 'Məlumat yüklənmədi. Bir az sonra yenidən yoxla.' : String(e));
  if (/Invalid login credentials/i.test(m)) return 'Email və ya parol yanlışdır.';
  if (/Email not confirmed/i.test(m)) return 'Email təsdiqlənməyib. Poçtundakı linkə bas.';
  if (/already registered/i.test(m)) return 'Bu email ilə artıq hesab var. Daxil ol.';
  if (/Password should be/i.test(m)) return 'Parol ən azı 6 simvol olmalıdır.';
  if (/rate limit/i.test(m)) return 'Çox cəhd oldu. Bir az sonra yenidən yoxla.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'İnternet bağlantısı yoxdur.';
  return m;
}

const ICONS = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  vlist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>',
  vgrid4: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
  vgrid6: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="4" width="6" height="7" rx="1.5"/><rect x="9" y="4" width="6" height="7" rx="1.5"/><rect x="16" y="4" width="6" height="7" rx="1.5"/><rect x="2" y="13" width="6" height="7" rx="1.5"/><rect x="9" y="13" width="6" height="7" rx="1.5"/><rect x="16" y="13" width="6" height="7" rx="1.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/></svg>',
  trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V8l9-5 9 5v13"/><path d="M7 21v-8h10v8"/><path d="M7 17h10"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 18v-6M9 15l3 3 3-3"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>'
};
const icon = (name, cls) => h('span', { class: cls || 'ico', html: ICONS[name], style: 'display:inline-grid' });

/* ---------- money rules ---------- */
const fees = () => ({ ...DEFAULT_FEES, ...(S.settings?.payment_fees || {}) });
const tiers = () => (S.settings?.delivery_tiers?.length ? S.settings.delivery_tiers : DEFAULT_TIERS).slice().sort((a, b) => a.min - b.min);
function deliveryFee(revenue, pkg) {
  let fee = 0;
  for (const t of tiers()) if (revenue >= Number(t.min)) fee = Number(t[pkg] ?? 0);
  return fee;
}
function estDeduction(revenue, commissionPct, method, pkg) {
  const f = fees()[method] ?? 1.5;
  return round2(revenue * (Number(commissionPct) || 0) / 100 + revenue * f / 100 + deliveryFee(revenue, pkg));
}
// The three parts of Birmarket's deduction, for showing them line by line.
function dedLines(revenue, commissionPct, method, pkg, deliv) {
  const cp = Number(commissionPct) || 0, f = fees()[method] ?? 1.5;
  const t = (x) => String(round2(x)).replace('.', ',');
  return [
    ['Komissiya ' + t(cp) + '%', round2(revenue * cp / 100)],
    ['Ödəniş haqqı ' + t(f) + '% (' + method + ')', round2(revenue * f / 100)],
    deliv ? ['Logistika (sifarişdəki payı, ' + deliv.pkg + ')', deliv.fee] : ['Logistika (' + pkg + ')', deliveryFee(revenue, pkg)],
  ].map(([l, v]) => h('div', { class: 'line sub' }, h('span', null, '· ' + l), h('span', null, '−' + money(v))));
}
const logoMark = (style) => h('img', { class: 'logo-mark', src: 'icons/icon.svg?v=4', alt: 'EloriaStore', style: style || '' });
const productById = (id) => S.products.find((p) => p.id === id);
// Several products in one Birmarket order share one delivery fee: it is worked out on the order
// total with the biggest package, then split over the lines by their share of the revenue.
const lineRev = (x) => round2(x.qty * x.unit_price);
const pkgOf = (x) => (productById(x.product_id) || {}).package_type || 'Paket';
function orderLines(s) {
  if (!s.order_id) return [s];
  const others = S.sales.filter((x) => x.order_id === s.order_id && x.id !== s.id);
  return [s, ...others].sort((a, b) => (a.created_at || '9').localeCompare(b.created_at || '9'));
}
function orderDelivery(s) {
  if (isDirect(s)) return null;
  const live = VOID.includes(s.status) ? [s] : orderLines(s).filter((x) => x === s || !VOID.includes(x.status));
  if (live.length < 2) return null;
  const total = live.reduce((t, x) => t + lineRev(x), 0);
  const pkg = live.map(pkgOf).reduce((a, b) => PACKAGES.indexOf(b) > PACKAGES.indexOf(a) ? b : a);
  return { pkg, count: live.length, total: round2(total), fee: total ? round2(deliveryFee(total, pkg) * lineRev(s) / total) : 0 };
}
function saleCalc(s) {
  const p = productById(s.product_id) || {};
  const revenue = round2(s.qty * s.unit_price);
  if (isDirect(s)) {
    const cost0 = round2(s.qty * (s.unit_cost != null ? Number(s.unit_cost) : (Number(p.purchase_price) || 0)));
    return { revenue, est: 0, ded: 0, payout: revenue, cost: cost0, profit: round2(revenue - cost0), over: 0, product: p, od: null };
  }
  const od = orderDelivery(s);
  const est = od ? round2(revenue * (Number(p.commission_pct) || 0) / 100 + revenue * (fees()[s.payment_method] ?? 1.5) / 100 + od.fee)
    : estDeduction(revenue, p.commission_pct, s.payment_method, p.package_type || 'Paket');
  const ded = s.actual_deduction != null ? Number(s.actual_deduction) : est;
  const payout = round2(revenue - ded);
  const cost = round2(s.qty * (s.unit_cost != null ? Number(s.unit_cost) : (Number(p.purchase_price) || 0)));
  const over = s.actual_deduction != null ? round2(Number(s.actual_deduction) - est) : 0;
  return { revenue, est, ded, payout, cost, profit: round2(payout - cost), over, product: p, od };
}
function soldQty(productId) {
  return S.sales.filter((s) => s.product_id === productId && !VOID.includes(s.status)).reduce((t, s) => t + s.qty, 0);
}
// refused, and the goods are not back yet: not on the shelf until the status is 'Qaytarıldı'
const isAway = (s) => s.status === 'İmtina' || s.status === 'Mal qayıdır';
const awayQty = (productId) => S.sales.filter((s) => s.product_id === productId && isAway(s)).reduce((t, s) => t + s.qty, 0);
function stockOf(p) { return (p.purchased_qty || 0) - soldQty(p.id) - awayQty(p.id); }
// bought from the wholesaler only when an order comes in: no stock is kept
const onOrder = (p) => !!p && p.sourcing === 'order';
const onHand = (p) => onOrder(p) ? 0 : Math.max(0, stockOf(p));
// goods value split: what is on the shelf vs. what is listed and bought only on order (1 unit each)
function invTotals(list = S.products.filter((p) => !p.archived)) {
  const st = { n: 0, units: 0, cost: 0, sale: 0 }, od = { n: 0, units: 0, cost: 0, sale: 0 };
  for (const p of list) {
    if (onOrder(p)) { od.n++; od.units++; od.cost += p.purchase_price; od.sale += p.sale_price; }
    else { const u = onHand(p); if (u > 0) st.n++; st.units += u; st.cost += u * p.purchase_price; st.sale += u * p.sale_price; }
  }
  for (const o of [st, od]) { o.cost = round2(o.cost); o.sale = round2(o.sale); }
  return { st, od, all: { units: st.units + od.units, cost: round2(st.cost + od.cost), sale: round2(st.sale + od.sale) } };
}
function stockStatus(p) {
  if (onOrder(p)) return { label: 'Sifarişlə', cls: 'info' };
  const st = stockOf(p);
  if (st <= 0) return { label: 'Bitib', cls: 'bad' };
  if (p.min_stock != null && st <= p.min_stock) return { label: 'Azalır', cls: 'warn' };
  return { label: 'Normal', cls: 'ok' };
}
function unitEconomics(p, method = 'Bank kartı') {
  const sale = Number(p.sale_price) || 0;
  const ded = estDeduction(sale, p.commission_pct, method, p.package_type || 'Paket');
  const profit = round2(sale - ded - (Number(p.purchase_price) || 0));
  // margin on the money that actually arrives (price minus Birmarket's cut), as on the Panel
  return { ded, profit, margin: sale - ded > 0 ? profit / (sale - ded) : null };
}
const BUCKET = 'product-images';
function imageUrl(path) { return path ? sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null; }
// lists show the small copy (~25 KB); the full photo is only for the product page
const thumbUrl = (p) => p ? imageUrl(p.thumb_path || p.image_path) : null;
// product page: show the small copy at once, swap in the sharp one when it has arrived
function heroImg(p) {
  const img = h('img', { class: 'product-hero', src: thumbUrl(p), alt: p.name });
  if (p.thumb_path) { const full = new Image(); full.onload = () => { img.src = full.src; }; full.src = imageUrl(p.image_path); }
  return img;
}
function productAvatar(p, big) {
  const url = big ? imageUrl(p && p.image_path) : thumbUrl(p);
  const box = h('div', { class: 'avatar' + (big ? ' big' : '') + (url ? ' has-img' : '') }, initials(p && p.name));
  if (url) {
    const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => { img.remove(); box.classList.remove('has-img'); });
    box.append(img);
  }
  return box;
}
// Shrink a photo to max 900px JPEG before upload, so it loads fast and stays under the 2 MB limit.
async function compressImage(file, max = 900, q = 0.82) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let w, hgt, src = bmp;
  if (!bmp) {
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  w = src.width; hgt = src.height;
  const k = Math.min(1, max / Math.max(w, hgt));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hgt * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
}
async function uploadProductImage(productId, blob, suffix = '') {
  const path = `${S.storeId}/${productId}-${Date.now()}${suffix}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (error) throw error;
  return path;
}
const makeThumb = (blob) => compressImage(blob, 400, 0.78);
async function removeProductImage(...paths) { paths = paths.filter(Boolean); if (paths.length) await sb.storage.from(BUCKET).remove(paths); }
// Photos added before thumbnails existed: make the small copy once, in the background.
let thumbsRunning = false;
async function backfillThumbs() {
  if (thumbsRunning || !canEdit()) return; thumbsRunning = true;
  let done = 0;
  try {
    for (const p of S.products.filter((x) => x.image_path && !x.thumb_path)) {
      try {
        const r = await fetch(imageUrl(p.image_path)); if (!r.ok) continue;
        const t = await makeThumb(await r.blob()); if (!t) continue;
        const path = await uploadProductImage(p.id, t, '-t');
        const { error } = await sb.from('products').update({ thumb_path: path }).eq('id', p.id);
        if (error) { removeProductImage(path).catch(() => {}); continue; }
        p.thumb_path = path; done++;
      } catch { /* try again next time the app opens */ }
    }
  } finally { thumbsRunning = false; }
  if (done && !$sheet.childElementCount) render();
}
/* payout countdown: Birmarket transfers within N business days (Mon–Fri, minus Azerbaijan's holidays) after delivery */
// same date every year
const HOLIDAYS_FIXED = new Set(['01-01', '01-02', '01-20', '03-08', '03-20', '03-21', '03-22', '03-23', '03-24', '05-09', '05-28', '06-15', '06-26', '11-08', '11-09', '12-31']);
// Ramazan, Qurban and moved rest days: announced each December for the next year (sosial.gov.az, five-day week). 2027 gives the official 241 working days.
const HOLIDAYS_YEAR = new Set(['2027-01-04', '2027-03-09', '2027-03-10', '2027-03-25', '2027-03-26', '2027-05-10', '2027-05-16', '2027-05-17', '2027-05-18', '2027-06-28']);
const isWorkday = (d) => { const iso = localISO(d), w = d.getDay(); return w !== 0 && w !== 6 && !HOLIDAYS_FIXED.has(iso.slice(5)) && !HOLIDAYS_YEAR.has(iso); };
const payoutDays = () => Number(S.settings?.payout_business_days ?? 5);
function addBusinessDays(iso, n) { const d = parseISO(iso); let left = n; while (left > 0) { d.setDate(d.getDate() + 1); if (isWorkday(d)) left--; } return localISO(d); }
function businessDaysUntil(fromIso, toIso) {
  if (toIso === fromIso) return 0;
  const sign = toIso > fromIso ? 1 : -1; let a = parseISO(sign > 0 ? fromIso : toIso); const b = sign > 0 ? toIso : fromIso; let n = 0;
  while (localISO(a) < b) { a.setDate(a.getDate() + 1); if (isWorkday(a)) n++; }
  return n * sign;
}
function awaitingPayout(s) { return s.status === 'Çatdırıldı' && !s.payout_date; }
function payoutInfo(s) {
  if (!awaitingPayout(s)) return null;
  const due = addBusinessDays(s.delivered_date || s.date, payoutDays());
  const left = businessDaysUntil(localISO(), due);
  const tmr = parseISO(localISO()); tmr.setDate(tmr.getDate() + 1);
  let text, cls;
  if (left > 1 || (left === 1 && due !== localISO(tmr))) { text = `Ödənişə ${left} iş günü`; cls = 'info'; }
  else if (left === 1) { text = 'Ödəniş sabah'; cls = 'warn'; }
  else if (due === localISO()) { text = 'Ödəniş bu gün'; cls = 'warn'; }
  else if (left === 0) { text = 'Ödəniş gözlənilir'; cls = 'warn'; } // due day passed, only days off since
  else { text = `Ödəniş ${-left} iş günü gecikir`; cls = 'bad'; }
  return { due, left, text, cls };
}
function statusPill(st) {
  const cls = st === 'Çatdırıldı' ? 'ok' : VOID.includes(st) ? 'bad' : 'warn';
  return h('span', { class: 'pill ' + cls }, stLabel(st));
}
function nextSku() {
  let max = 0;
  for (const p of S.products) { const m = /(\d+)$/.exec(p.sku || ''); if (m) max = Math.max(max, Number(m[1])); }
  return 'PRD-' + String(max + 1).padStart(3, '0');
}

/* ---------- Birmarket commission list (from the old sheet's Komissiyalar tab) ---------- */
let COMM = null, commLoading = null;
const normTxt = (t) => (t || '').toLocaleLowerCase('az').replace(/[ı]/g, 'i').replace(/ə/g, 'e').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g');
function loadCommissions() {
  if (COMM) return Promise.resolve(COMM);
  if (!commLoading) commLoading = fetch('data/commissions.json?v=1').then((r) => { if (!r.ok) throw new Error('Komissiya siyahısı yüklənmədi'); return r.json(); })
    .then((d) => (COMM = d.rows.map(([g, sub, pct]) => ({ grp: d.groups[g], sub, pct, label: d.groups[g] + ' › ' + sub, key: normTxt(sub + ' ' + d.groups[g]) }))))
    .catch((e) => { commLoading = null; throw e; });
  return commLoading;
}
function findCommission(label) { return COMM && label ? COMM.find((c) => c.label === label) || null : null; }
// Search box: type a product type, pick a Birmarket sub-category, its commission is filled in.
function commissionPicker(current, onPick) {
  const wrap = h('div', { class: 'cpick' });
  const input = h('input', { class: 'input', type: 'search', placeholder: 'Məs. qulaqlıq, ətir, led lent…', autocomplete: 'off' });
  const chosen = h('div');
  const results = h('div', { class: 'cpick-list hidden' });
  let sel = current || null;
  const drawChosen = () => {
    const c = findCommission(sel);
    chosen.replaceChildren(sel ? h('div', { class: 'cpick-chosen' },
      h('div', { style: 'min-width:0' }, h('div', { class: 'item-title' }, sel.split(' › ')[1] || sel), h('div', { class: 'small muted' }, sel.split(' › ')[0])),
      c ? h('span', { class: 'pill info num' }, String(c.pct).replace('.', ',') + '%') : null,
      h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { sel = null; onPick(null); drawChosen(); input.focus(); } }, 'Dəyiş')) : '');
    input.classList.toggle('hidden', !!sel);
  };
  const search = async () => {
    const q = normTxt(input.value.trim());
    if (q.length < 2) { results.classList.add('hidden'); return; }
    let list;
    try { list = await loadCommissions(); } catch (e) { results.replaceChildren(h('div', { class: 'small muted', style: 'padding:10px' }, errText(e))); results.classList.remove('hidden'); return; }
    const words = q.split(/\s+/);
    const hits = list.filter((c) => words.every((w) => c.key.includes(w)))
      .sort((a, b) => (normTxt(a.sub).startsWith(q) ? 0 : 1) - (normTxt(b.sub).startsWith(q) ? 0 : 1) || a.sub.length - b.sub.length).slice(0, 30);
    results.replaceChildren(...(hits.length ? hits.map((c) => h('button', { type: 'button', class: 'cpick-item', onclick: () => { sel = c.label; input.value = ''; results.classList.add('hidden'); drawChosen(); onPick(c); } },
      h('div', { style: 'min-width:0;flex:1' }, h('div', { style: 'font-weight:600' }, c.sub), h('div', { class: 'small muted' }, c.grp)),
      h('span', { class: 'pill info num' }, String(c.pct).replace('.', ',') + '%'))) : [h('div', { class: 'small muted', style: 'padding:10px' }, 'Tapılmadı. Başqa söz yoxla və ya faizi əl ilə yaz.')]));
    results.classList.remove('hidden');
  };
  input.addEventListener('input', search);
  loadCommissions().then(drawChosen).catch(() => {});
  drawChosen();
  wrap.append(chosen, input, results);
  return wrap;
}

/* ---------- data ---------- */
async function loadAll() {
  const [st, cats, prods, sales, exps, sps, cms] = await Promise.all([
    sb.from('settings').select('*').maybeSingle(),
    sb.from('categories').select('*').order('name'),
    sb.from('products').select('*').order('sku'),
    sb.from('sales').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('expenses').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('stock_purchases').select('*').order('date', { ascending: false }),
    sb.from('cash_moves').select('*').order('date', { ascending: false }).order('created_at', { ascending: false })
  ]);
  for (const r of [st, cats, prods, sales, exps, sps, cms]) if (r.error) throw r.error;
  S.cashMoves = cms.data.map((m) => ({ ...m, amount: Number(m.amount) }));
  S.stockPurchases = sps.data.map((x) => ({ ...x, unit_cost: Number(x.unit_cost) || 0 }));
  S.settings = st.data;
  S.categories = cats.data;
  S.products = prods.data.map(normProduct);
  S.sales = sales.data.map(normSale);
  S.expenses = exps.data.map((e) => ({ ...e, amount: Number(e.amount) }));
  const sh = await sb.from('shopping_list').select('*').order('created_at');
  S.shop = sh.error ? [] : sh.data.map(normShop);
}
function normProduct(p) { return { ...p, purchase_price: Number(p.purchase_price), sale_price: Number(p.sale_price), commission_pct: Number(p.commission_pct) }; }
// old names: 'Yolda' is 'Kuryerdə', 'Ləğv edildi' is 'Qaytarıldı' or, with the goods still out, 'Mal qayıdır'
const OLD_STATUS = (s) => s.status === 'Yolda' ? 'Kuryerdə' : s.status === 'Ləğv edildi' ? (s.goods_away ? 'Mal qayıdır' : 'Qaytarıldı') : s.status;
function normSale(s) { return { ...s, status: OLD_STATUS(s), unit_cost: s.unit_cost == null ? null : Number(s.unit_cost), unit_price: Number(s.unit_price), actual_deduction: s.actual_deduction == null ? null : Number(s.actual_deduction) }; }
const isOwner = () => S.role === 'owner';
const canEdit = () => S.role === 'owner' || S.role === 'editor';
const ROLE_LABEL = { viewer: 'Yalnız baxış', editor: 'Redaktə edə bilər' };
async function run(fn, okMsg) {
  if (!canEdit()) { toast('Sənin yalnız baxış icazən var'); throw new Error('readonly'); }
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(errText(e)); throw e; }
}

/* ---------- auth ---------- */
function renderAuth(mode = 'login', msg) {
  const email = h('input', { class: 'input', type: 'email', autocomplete: 'email', placeholder: 'email@nümunə.az', required: true });
  const pass = h('input', { class: 'input', type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', placeholder: 'Ən azı 6 simvol', required: true, minlength: '6' });
  const err = h('div', { class: 'error hidden' });
  const info = msg ? h('div', { class: 'note info' }, msg) : null;
  const btn = h('button', { class: 'btn primary block', type: 'submit' }, mode === 'login' ? 'Daxil ol' : mode === 'signup' ? 'Qeydiyyatdan keç' : 'Linki göndər');
  const form = h('form', {
    onsubmit: async (ev) => {
      ev.preventDefault(); err.classList.add('hidden'); btn.disabled = true;
      try {
        if (mode === 'login') {
          const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
          if (error) throw error;
        } else if (mode === 'signup') {
          const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: pass.value, options: { emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          if (!data.session) return renderAuth('login', 'Hesab yaradıldı. Poçtuna təsdiq linki göndərdik: linkə bas, sonra bura qayıdıb daxil ol.');
        } else {
          const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
          if (error) throw error;
          return renderAuth('login', 'Parolu yeniləmək üçün poçtuna link göndərdik.');
        }
      } catch (e) { err.textContent = errText(e); err.classList.remove('hidden'); }
      finally { btn.disabled = false; }
    }
  },
    info,
    h('div', { class: 'field' }, h('label', null, 'Email'), email),
    mode !== 'reset' ? h('div', { class: 'field' }, h('label', null, 'Parol'), pass) : null,
    err, btn
  );
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'auth-card' },
    h('div', { class: 'auth-brand' }, logoMark(), h('div', { class: 'brand-name' }, 'EloriaStore')),
    h('h1', null, mode === 'login' ? 'Xoş gəldin' : mode === 'signup' ? 'Hesab yarat' : 'Parolu unutdum'),
    h('p', { class: 'muted' }, 'Birmarket satışların, məhsulların və mənfəətin bir yerdə.'),
    form,
    h('div', { class: 'auth-switch' },
      mode === 'login' ? [h('button', { class: 'link', type: 'button', onclick: () => renderAuth('reset') }, 'Parolu unutdum')]
        : h('button', { class: 'link', type: 'button', onclick: () => renderAuth('login') }, 'Artıq hesabım var')
    )
  )));
}
function renderNewPassword() {
  const pass = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', minlength: '6', required: true });
  const err = h('div', { class: 'error hidden' });
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'auth-card' },
    logoMark(), h('h1', null, 'Yeni parol'),
    h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        const { error } = await sb.auth.updateUser({ password: pass.value });
        if (error) { err.textContent = errText(error); err.classList.remove('hidden'); return; }
        toast('Parol yeniləndi'); boot();
      }
    }, h('div', { class: 'field' }, h('label', null, 'Yeni parol'), pass), err, h('button', { class: 'btn primary block' }, 'Yadda saxla'))
  )));
}

/* ---------- shell ---------- */
const NAV = [
  { id: 'panel', label: 'Panel', icon: 'home' },
  { id: 'orders', label: 'Sifarişlər', icon: 'orders' },
  { id: 'products', label: 'Məhsullar', icon: 'box' },
  { id: 'cash', label: 'Kassa', icon: 'cash' },
  { id: 'stock', label: 'Anbar', icon: 'stock' },
  { id: 'expenses', label: 'Xərclər', icon: 'wallet' },
  { id: 'report', label: 'Hesabat', icon: 'doc' },
  { id: 'calc', label: 'Kalkulyator', icon: 'calc' },
  { id: 'settings', label: 'Ayarlar', icon: 'gear' }
];
function go(view) { S.view = view; location.hash = view; render(); window.scrollTo(0, 0); }
function render() {
  if (!S.user) return;
  const views = { panel: viewPanel, orders: viewOrders, products: viewProducts, expenses: viewExpenses, cash: viewCash, stock: viewStock, report: viewReport, calc: viewCalc, settings: viewSettings, more: viewMore };
  if (S.view === 'settings' && !isOwner()) S.view = 'more';
  const content = (views[S.view] || viewPanel)();
  const roleBadge = isOwner() ? null : h('div', { class: 'role-badge' }, icon('eye'), ROLE_LABEL[S.role]);
  const side = h('aside', { class: 'sidebar' },
    h('div', { class: 'brand' }, logoMark(), 'EloriaStore'),
    h('button', { class: 'side-btn side-sell', onclick: () => openSaleSheet() }, icon('plus'), 'Satış et'),
    NAV.filter((n) => n.id !== 'settings' || isOwner()).map((n) => h('button', { class: 'side-btn' + (S.view === n.id ? ' active' : ''), onclick: () => go(n.id) }, icon(n.icon), n.label)),
    (() => {
      const cur = localStorage.getItem('theme') || 'auto', nm = personName(S.user.id) || S.user.email;
      const cycle = () => { const order = THEMES.map((t) => t[0]); const nx = order[(order.indexOf(cur) + 1) % order.length]; localStorage.setItem('theme', nx); applyTheme(nx); render(); };
      return h('div', { class: 'side-foot' },
        h('div', { class: 'side-user' },
          h('span', { class: 'side-av' }, initials(nm)),
          h('div', { class: 'side-un' }, h('b', null, nm), h('span', null, isOwner() ? 'Sahib' : ROLE_LABEL[S.role] || '')),
          h('button', { class: 'side-theme', onclick: cycle, title: 'Görünüş: ' + Object.fromEntries(THEMES)[cur], 'aria-label': 'Görünüşü dəyiş' }, h('span', { class: 'ico', html: cur === 'dark' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' : cur === 'light' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>' }))));
    })()
  );
  const moreActive = ['expenses', 'cash', 'stock', 'report', 'calc', 'settings', 'more'].includes(S.view);
  const bottom = h('nav', { class: 'bottom-nav', 'aria-label': 'Əsas menyu' },
    h('button', { class: 'nav-btn' + (S.view === 'panel' ? ' active' : ''), onclick: () => go('panel') }, icon('home'), 'Panel'),
    h('button', { class: 'nav-btn' + (S.view === 'orders' ? ' active' : ''), onclick: () => go('orders') }, icon('orders'), 'Sifarişlər'),
    h('div', { class: 'fab-wrap' }, h('button', { class: 'fab', 'aria-label': 'Satış et', onclick: () => openSaleSheet() }, icon('plus'))),
    h('button', { class: 'nav-btn' + (S.view === 'products' ? ' active' : ''), onclick: () => go('products') }, icon('box'), 'Məhsullar'),
    h('button', { class: 'nav-btn' + (moreActive ? ' active' : ''), onclick: () => go('more') }, icon('more'), 'Daha çox')
  );
  $app.replaceChildren(h('div', { class: 'shell' }, side, h('main', { class: 'main' }, roleBadge, content), bottom));
}
function topbar(title, action) { return h('div', { class: 'topbar' }, h('h1', null, title), action || null); }

/* ---------- sheet ---------- */
function openSheet(title, body, opts = {}) {
  const close = () => { $sheet.replaceChildren(); document.body.style.overflow = ''; opts.onClose && opts.onClose(); };
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => e.stopPropagation() },
    h('div', { class: 'sheet-handle' }),
    h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Bağla', onclick: close }, icon('close'))),
    body
  );
  const back = h('div', { class: 'sheet-backdrop', onclick: close }, sheet);
  $sheet.replaceChildren(back);
  document.body.style.overflow = 'hidden';
  const first = sheet.querySelector('input:not([type=hidden]), select');
  if (first && opts.focus !== false && window.matchMedia('(min-width: 900px)').matches) first.focus();
  return close;
}
function field(label, input, hint) { return h('div', { class: 'field' }, h('label', null, label), input, hint ? h('div', { class: 'small muted' }, hint) : null); }
function select(options, value, attrs = {}) {
  return h('select', { class: 'input', ...attrs }, options.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    const opt = h('option', { value: v }, l); if (String(v) === String(value)) opt.selected = true; return opt;
  }));
}
function confirmSheet(title, text, okLabel, onOk) {
  const close = openSheet(title, h('div', null,
    h('p', { class: 'muted', style: 'margin-top:0' }, text),
    h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => close() }, 'İmtina'), h('button', { class: 'btn danger', onclick: async () => { close(); await onOk(); } }, okLabel))
  ));
}

/* ---------- period ---------- */
function periodRange(period = S.period) {
  const today = localISO();
  const d = new Date();
  if (period === 'today') return { from: today, to: today, label: 'Bu gün', prev: { from: addDays(today, -1), to: addDays(today, -1) } };
  if (period === 'week') {
    const dow = (d.getDay() + 6) % 7; const from = addDays(today, -dow);
    return { from, to: addDays(from, 6), label: 'Bu həftə', prev: { from: addDays(from, -7), to: addDays(from, -1) } };
  }
  if (period === 'month' || period === 'custom') {
    let y = d.getFullYear(), m = d.getMonth();
    if (period === 'custom' && S.customMonth) { [y, m] = S.customMonth.split('-').map(Number); m -= 1; }
    const from = localISO(new Date(y, m, 1)), to = localISO(new Date(y, m + 1, 0));
    return { from, to, label: MONTHS[m] + ' ' + y, prev: { from: localISO(new Date(y, m - 1, 1)), to: localISO(new Date(y, m, 0)) } };
  }
  return { from: '0000-01-01', to: '9999-12-31', label: 'Bütün dövr', prev: null };
}
const inRange = (iso, r) => iso >= r.from && iso <= r.to;
// Profit counts only money the user confirmed with "Pul köçdü" (payout_date set), by the date it arrived.
function isPaid(s) { return s.status === 'Çatdırıldı' && !!s.payout_date && s.actual_deduction != null; }
function summarize(r) {
  const o = summarizeRaw(r); o.margin = o.payout ? o.net / o.payout : null; return o;
}
function summarizeRaw(r) {
  const sales = S.sales.filter((s) => inRange(s.date, r));
  const valid = sales.filter((s) => !VOID.includes(s.status));
  const pending = valid.filter((s) => PENDING.includes(s.status));
  const paid = S.sales.filter((s) => isPaid(s) && inRange(s.payout_date, r));
  const sum = (arr, f) => round2(arr.reduce((t, s) => t + f(saleCalc(s)), 0));
  const exp = round2(S.expenses.filter((e) => inRange(e.date, r)).reduce((t, e) => t + e.amount, 0));
  const pRev = sum(paid, (c) => c.revenue), pProfit = sum(paid, (c) => c.profit);
  return {
    revenue: sum(valid, (c) => c.revenue), orders: valid.length, units: valid.reduce((t, s) => t + s.qty, 0),
    paidCount: paid.length, pRev, payout: sum(paid, (c) => c.payout), deductions: sum(paid, (c) => c.ded), cost: sum(paid, (c) => c.cost),
    grossProfit: pProfit, expenses: exp, net: round2(pProfit - exp), margin: null,
    pendingCount: pending.length, pendingAmount: sum(pending, (c) => c.revenue),
    returned: sales.filter((s) => VOID.includes(s.status)).length, allOrders: sales.length,
    overcharged: paid.filter((s) => saleCalc(s).over > 0.1),
    expByType: [...S.expenses.filter((e) => inRange(e.date, r)).reduce((m, e) => m.set(e.type, round2((m.get(e.type) || 0) + e.amount)), new Map())].sort((a, b) => b[1] - a[1]),
    stockSpend: round2((S.stockPurchases || []).filter((x) => inRange(x.date, r)).reduce((t, x) => t + x.qty * x.unit_cost, 0)),
    paidList: paid,
    directIn: sum(paid.filter(isDirect), (c) => c.payout), directCount: paid.filter(isDirect).length
  };
}
// Money still to come: delivered-but-unpaid and on-the-way orders, at the app's estimate.
function expectedSummary() {
  const open = S.sales.filter((s) => !VOID.includes(s.status) && !isPaid(s));
  const cs = open.map(saleCalc);
  return { count: open.length, payout: round2(cs.reduce((t, c) => t + c.payout, 0)), profit: round2(cs.reduce((t, c) => t + c.profit, 0)) };
}
function incomeExpenseCard(cur, r) {
  const L = (label, v, o = {}) => h('div', { class: 'line' + (o.cls ? ' ' + o.cls : '') },
    h('span', null, label), h('span', { style: o.color ? 'color:' + o.color : null }, (Math.abs(v) < 0.005 ? '' : (o.sign || '')) + money(Math.abs(v) < 0.005 ? 0 : v)));
  const col = (v) => v >= 0 ? 'var(--ok)' : 'var(--bad)';
  const cashNet = round2(cur.payout - cur.stockSpend - cur.expenses);
  // where each manat of revenue went: profit, goods cost, Birmarket, expenses
  // income is what actually arrived in the account (after Birmarket's cut); it splits into
  // the cost of the goods sold, expenses and what is left as profit
  const inc = cur.payout;
  const parts = [
    { k: 'profit', label: 'Xalis mənfəət', v: Math.max(0, cur.net), cls: 's1' },
    { k: 'cost', label: 'Malın alış dəyəri', v: cur.cost, cls: 's2' },
    { k: 'exp', label: 'Xərclər', v: cur.expenses, cls: 's4' }
  ];
  const whole = Math.max(inc, parts.reduce((t, x) => t + x.v, 0)) || 1;
  const loss = cur.net < 0 ? -cur.net : 0;
  const tip = h('div', { class: 'chart-tip hidden' });
  const bar = h('div', { class: 'split-bar', role: 'img', 'aria-label': 'Gəlirin bölgüsü' },
    parts.filter((x) => x.v > 0).map((x) => {
      const seg = h('i', { class: x.cls, style: `flex-grow:${x.v}` });
      const show = () => { tip.textContent = `${x.label}: ${money(x.v)} · ${pct(inc ? x.v / inc : null)}`; tip.style.left = (seg.offsetLeft + seg.offsetWidth / 2) + 'px'; tip.style.top = '0px'; tip.classList.remove('hidden'); };
      seg.addEventListener('pointerenter', show); seg.addEventListener('pointerdown', show); seg.addEventListener('pointerleave', () => tip.classList.add('hidden'));
      return seg;
    }),
    loss && inc ? h('b', { class: 'rev-mark', style: `left:${inc / whole * 100}%` }) : null);
  const legend = h('div', { class: 'split-legend num' }, parts.map((x) => (x.k === 'profit' && loss) ? null :
    h('div', { class: 'sl-row' }, h('i', { class: x.cls }), h('span', null, x.label), h('b', null, money(x.v)), h('em', null, pct(inc ? x.v / inc : null)))),
    loss ? h('div', { class: 'sl-row loss' }, h('i', { class: 'lossdot' }), h('span', null, 'Ziyan (xərclər gəliri keçib)'), h('b', null, '−' + money(loss)), h('em', null, '')) : null);
  const tabs = [['pl', 'Mənfəət hesabı'], ['cash', 'Pul axını']];
  const which = S.ieTab || 'pl';
  const body = which === 'pl'
    ? h('div', { class: 'breakdown num' },
      L(`Satış qiyməti (${cur.paidCount} sifariş)`, cur.pRev, { cls: 'sub' }),
      L('Birmarket tutub', cur.deductions, { cls: 'sub', sign: '−' }),
      L(cur.directIn ? 'Gəlir (köçən + əldən)' : 'Gəlir (hesaba köçən)', cur.payout, { cls: 'strong', sign: '+' }),
      cur.directIn ? L(`· o cümlədən əldən satış (${cur.directCount})`, cur.directIn, { cls: 'sub' }) : null,
      L('Satılan malın alış dəyəri', cur.cost, { sign: '−' }),
      L('Satışdan qazanc', cur.grossProfit, { cls: 'total', color: col(cur.grossProfit) }),
      L('Xərclər', cur.expenses, { sign: '−' }),
      cur.expByType.map(([t, v]) => L('· ' + t, v, { cls: 'sub', sign: '−' })),
      L('Xalis mənfəət', cur.net, { cls: 'total big', color: col(cur.net) }))
    : h('div', null, h('div', { class: 'breakdown num' },
      L('Birmarket-dən daxil olan', round2(cur.payout - cur.directIn), { sign: '+', color: 'var(--ok)' }),
      cur.directIn ? L('Əldən satışdan', cur.directIn, { sign: '+', color: 'var(--ok)' }) : null,
      L('Mal alışına çıxan', cur.stockSpend, { sign: '−' }),
      L('Xərclərə çıxan', cur.expenses, { sign: '−' }),
      L('Pulun dəyişməsi', cashNet, { cls: 'total big', color: col(cashNet) })),
      h('div', { class: 'small muted' }, 'Mal alışı xərc sayılmır: o pul anbara qoyulur. Mal satılanda onun alış dəyəri mənfəət hesabına düşür.'));
  return h('div', { class: 'card ie' },
    h('div', { class: 'section-title' }, 'Gəlir hara gedir', h('span', { class: 'small muted', style: 'font-weight:500' }, money(inc) + ' hesaba köçüb')),
    inc || cur.expenses ? h('div', { class: 'split-wrap' }, bar, tip) : h('div', { class: 'empty' }, 'Bu dövrdə pulu köçmüş satış yoxdur.'),
    inc || cur.expenses ? legend : null,
    cur.pRev ? h('div', { class: 'small muted', style: 'margin-top:6px' }, `Satış qiyməti ${money(cur.pRev)} − Birmarket ${money(cur.deductions)} = ${money(inc)}` + (cur.directIn ? ` (əldən ${money(cur.directIn)} daxil)` : '')) : null,
    h('div', { class: 'seg seg-wide', style: 'margin:14px 0 10px' }, tabs.map(([id, l]) => h('button', { class: which === id ? 'active' : '', onclick: () => { S.ieTab = id; render(); } }, l))),
    body);
}
// Per-product results for the period, from sales whose money has arrived. "Plan" is what the
// product's current price, commission and package would give per sale, for comparison.
function productStats(cur) {
  const m = new Map();
  for (const s of cur.paidList) {
    const c = saleCalc(s); const o = m.get(s.product_id) || { p: c.product, qty: 0, rev: 0, ded: 0, cost: 0, profit: 0 };
    o.qty += s.qty; o.rev += c.revenue; o.ded += c.ded; o.cost += c.cost; o.profit += c.profit; m.set(s.product_id, o);
  }
  return [...m.values()].map((o) => {
    for (const k of ['rev', 'ded', 'cost', 'profit']) o[k] = round2(o[k]);
    o.paid = round2(o.rev - o.ded); o.margin = o.paid ? o.profit / o.paid : null; o.perUnit = o.qty ? round2(o.profit / o.qty) : 0;
    o.plan = o.p && o.p.id ? unitEconomics(o.p).margin : null;
    return o;
  });
}
function topProducts(cur) {
  const lowM = (S.settings?.low_margin ?? 15) / 100;
  const sortBy = S.marginSort || 'profit';
  const all = productStats(cur).sort((a, b) => sortBy === 'margin' ? (b.margin ?? -9) - (a.margin ?? -9) : b.profit - a.profit);
  if (!all.length) return h('div', { class: 'empty' }, 'Bu dövrdə pulu köçmüş satış yoxdur.');
  const rows = S.marginAll ? all : all.slice(0, 5);
  const tone = (m) => m == null ? 'muted' : m < 0 ? 'bad' : m < lowM ? 'warn' : 'ok';
  return h('div', null,
    h('div', { class: 'seg seg-wide', style: 'margin-bottom:6px' }, [['profit', 'Qazanca görə'], ['margin', 'Marjaya görə']].map(([id, l]) =>
      h('button', { class: sortBy === id ? 'active' : '', onclick: () => { S.marginSort = id; render(); } }, l))),
    h('div', { class: 'mrows' }, rows.map((o) => {
      const t = tone(o.margin);
      return h('button', { class: 'mrow', onclick: () => o.p.id && openProductDetail(o.p) },
        productAvatar(o.p),
        h('div', { class: 'mrow-main' },
          h('div', { class: 'mrow-top' }, h('span', { class: 'mrow-name' }, o.p.name || 'Silinmiş məhsul'), h('b', { class: 'num', style: 'color:' + (o.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, (o.profit >= 0 ? '+' : '') + money(o.profit))),
          h('div', { class: 'pm-bar' }, h('i', { class: t, style: `width:${Math.max(0, Math.min(100, (o.margin || 0) * 100))}%` })),
          h('div', { class: 'mrow-sub num' }, h('span', null, `${o.qty} əd. · köçüb ${money(o.paid)}`), h('span', null, h('span', { class: 'pill pm-pill ' + t }, pct(o.margin)), o.plan != null ? ' plan ' + pct(o.plan) : ''))));
    })),
    all.length > 5 ? h('button', { class: 'link small', style: 'margin-top:8px', onclick: () => { S.marginAll = !S.marginAll; render(); } }, S.marginAll ? 'Daha az göstər' : `Hamısını göstər (${all.length})`) : null,
    h('div', { class: 'small muted', style: 'margin-top:8px' }, `Faiz: real marja (xalis qazanc ÷ hesaba köçən). Plan: indiki qiymətlə gözlənilən. ${Math.round(lowM * 100)}%-dən aşağı sarı, ziyan qırmızı.`));
}

/* ---------- period report (PDF via print, Excel via CSV) ---------- */
function reportData(r) {
  const cur = summarize(r);
  const open = S.sales.filter((s) => !VOID.includes(s.status) && !isPaid(s) && inRange(s.date, r));
  return {
    r, cur, products: productStats(cur).sort((a, b) => b.profit - a.profit),
    paid: cur.paidList.slice().sort((a, b) => a.payout_date.localeCompare(b.payout_date)),
    expenses: S.expenses.filter((e) => inRange(e.date, r)).sort((a, b) => a.date.localeCompare(b.date)),
    open, cashNet: round2(cur.payout - cur.stockSpend - cur.expenses)
  };
}
function openReportSheet() {
  const body = h('div', { class: 'rep-sheet' });
  const paint = () => {
    const r = periodRange(); const d = reportData(r); const c = d.cur;
    const months = monthOptions();
    const openPay = round2(d.open.reduce((t, s) => t + saleCalc(s).payout, 0));
    const chips = h('div', { class: 'chips rep-chips' },
      [['month', 'Bu ay'], ['week', 'Bu həftə'], ['today', 'Bu gün'], ['all', 'Bütün dövr']].map(([id, l]) =>
        h('button', { class: 'chip' + (S.period === id ? ' active' : ''), onclick: () => { S.period = id; render(); paint(); } }, l)),
      months.length ? select([['', 'Başqa ay…'], ...months], S.period === 'custom' ? S.customMonth : '', {
        class: 'chip' + (S.period === 'custom' ? ' active' : ''), 'aria-label': 'Ay seç',
        onchange: (e) => { if (e.target.value) { S.period = 'custom'; S.customMonth = e.target.value; render(); paint(); } }
      }) : null);
    const tile = (label, v, opt = {}) => h('div', { class: 'rep-tile' + (opt.cls ? ' ' + opt.cls : '') }, h('span', null, label), h('b', { class: 'num', style: opt.color ? 'color:' + opt.color : null }, v));
    const col = (v) => v >= 0 ? 'var(--ok)' : 'var(--bad)';
    const inc = [
      ['Mənfəət hesabı və pul axını', null],
      ['Məhsullar üzrə qazanc və marja', d.products.length],
      ['Pulu köçmüş satışlar', d.paid.length],
      ['Xərclər', d.expenses.length],
      ['Pulu hələ köçməyən sifarişlər', d.open.length]];
    body.replaceChildren(
      chips,
      h('div', { class: 'rep-period small muted' }, r.from !== '0000-01-01' ? `${fmtDate(r.from)} – ${fmtDate(r.to)}` : 'Bütün qeydlər'),
      h('div', { class: 'rep-tiles' },
        tile('Xalis mənfəət', money(c.net), { cls: 'main', color: col(c.net) }),
        tile('Gəlir (köçən' + (c.directIn ? ' + əldən' : '') + ')', money(c.payout)),
        tile('Xərclər', money(c.expenses)),
        tile('Marja', pct(c.margin))),
      h('div', { class: 'rep-line small muted' }, `${c.paidCount} satışın pulu köçüb` + (d.open.length ? ` · ${d.open.length} sifariş gözlənilir (≈ ${money(openPay)})` : '')),
      h('div', { class: 'rep-inc' }, h('div', { class: 'small muted rep-inc-h' }, 'Hesabatda'),
        inc.map(([l, n]) => h('div', { class: 'rep-inc-row' + (n === 0 ? ' off' : '') }, h('span', { class: 'rep-dot' }), h('span', null, l), n == null ? null : h('span', { class: 'muted num' }, String(n))))),
      h('div', { class: 'btn-row rep-btns' },
        h('button', { class: 'btn primary', onclick: () => printReport(d) }, icon('doc'), 'PDF / Çap'),
        h('button', { class: 'btn', onclick: () => reportCSV(d) }, icon('vlist'), 'Excel (CSV)')),
      h('details', { class: 'rep-help small muted' }, h('summary', null, 'PDF necə saxlanır?'),
        h('div', null, 'Kompüterdə: çap pəncərəsində "PDF kimi saxla" seç.'),
        h('div', null, 'iPhone-da: Paylaş → Çap et → önizləməni iki barmaqla böyüt → Paylaş → Fayllarda saxla.')));
  };
  paint();
  openSheet('Hesabat', body);
}
function reportHTML(d) {
  const { cur, r } = d;
  const N = (v) => h('td', { class: 'n' }, v);
  const sec = (title, body, cls) => h('section', cls ? { class: cls } : null, h('h2', null, title), body);
  const table = (head, nums, rows, foot) => h('table', null,
    h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: nums.includes(i) ? 'n' : null }, x)))),
    h('tbody', null, rows), foot ? h('tfoot', null, foot) : null);
  const row = (cells, nums, cls) => h('tr', cls ? { class: cls } : null, cells.map((c, i) => nums.includes(i) ? N(typeof c === 'number' ? money(c) : c) : h('td', null, c ?? '')));
  const kv = (rows) => h('table', { class: 'rkv' }, h('tbody', null, rows.filter(Boolean).map(([k, v, cls]) => h('tr', cls ? { class: cls } : null, h('td', null, k), N(money(v))))));
  const name = (S.settings && S.settings.store_name) || 'EloriaStore';
  const openPay = round2(d.open.reduce((t, s) => t + saleCalc(s).payout, 0));
  const sign = (v) => (v < 0 ? 'neg' : 'pos');
  const kpi = (k, v, sub, cls) => h('div', { class: cls || null }, h('span', null, k), h('b', null, v), sub ? h('small', null, sub) : null);
  const prodName = (o) => h('td', { class: 'nm' }, o.p.sku ? h('span', { class: 'sku' }, o.p.sku + ' ') : null, o.p.name || 'Silinmiş məhsul');
  return h('div', { class: 'report' },
    h('header', null,
      h('div', null, h('div', { class: 'brand' }, name), h('h1', null, 'Satış və mənfəət hesabatı')),
      h('div', { class: 'meta' }, h('b', null, r.label), h('div', null, r.from !== '0000-01-01' ? `${fmtDate(r.from)} – ${fmtDate(r.to)}` : 'Bütün qeydlər'), h('div', null, 'Hazırlanıb: ' + fmtDate(localISO())))),
    h('div', { class: 'kpis' },
      kpi('Xalis mənfəət', money(cur.net), 'marja ' + pct(cur.margin), 'main ' + sign(cur.net)),
      kpi('Gəlir (hesaba köçən)', money(cur.payout), `${cur.paidCount} satış` + (cur.directIn ? ` · əldən ${money(cur.directIn)}` : '')),
      kpi('Xərclər', money(cur.expenses), cur.expByType.length ? cur.expByType.length + ' növ' : '—'),
      kpi('Gözlənilən köçürmə', money(openPay), d.open.length + ' sifariş')),
    h('div', { class: 'two' },
      sec('Mənfəət hesabı', kv([
        [`Satış qiyməti (${cur.paidCount} sifariş)`, cur.pRev, 'sub'], ['Birmarket tutub', -cur.deductions, 'sub'],
        [cur.directIn ? 'Gəlir (köçən + əldən)' : 'Gəlir (hesaba köçən)', cur.payout, 'b'], ['Satılan malın alış dəyəri', -cur.cost],
        ['Satışdan qazanc', cur.grossProfit, 'b'], ...cur.expByType.map(([t, v]) => ['Xərc: ' + t, -v, 'sub']),
        ['Xalis mənfəət', cur.net, 'b big ' + sign(cur.net)]])),
      sec('Pul axını', h('div', null, kv([
        ['Birmarket-dən daxil olan', round2(cur.payout - cur.directIn)], cur.directIn ? ['Əldən satışdan', cur.directIn] : null,
        ['Mal alışına çıxan', -cur.stockSpend], ['Xərclərə çıxan', -cur.expenses], ['Pulun dəyişməsi', d.cashNet, 'b big ' + sign(d.cashNet)]]),
        h('p', { class: 'note' }, 'Mal alışı xərc sayılmır: o pul anbara qoyulur. Mal satılanda onun alış dəyəri mənfəətdən çıxılır.')))),
    sec('Məhsullar üzrə qazanc və marja', d.products.length ? table(['Məhsul', 'Say', 'Satış', 'Tutulma', 'Köçən', 'Alış dəyəri', 'Qazanc', 'Marja', 'Plan'], [1, 2, 3, 4, 5, 6, 7, 8],
      d.products.map((o) => h('tr', null, prodName(o), N(String(o.qty)), ...[o.rev, o.ded, o.paid, o.cost].map((v) => N(money(v))), h('td', { class: 'n ' + sign(o.profit) }, money(o.profit)), N(pct(o.margin)), h('td', { class: 'n dim' }, pct(o.plan)))))
      : h('p', { class: 'empty' }, 'Bu dövrdə pulu köçmüş satış yoxdur.')),
    sec('Pulu köçmüş satışlar', d.paid.length ? table(['Sifariş', 'Köçüb', 'Məhsul', 'Say', 'Satış', 'Tutulma', 'Köçən', 'Alış', 'Qazanc'], [3, 4, 5, 6, 7, 8],
      d.paid.map((s) => { const c = saleCalc(s); return row([fmtDate(s.date), isDirect(s) ? 'əldən' : fmtDate(s.payout_date), c.product.name || '', String(s.qty), c.revenue, c.ded, c.payout, c.cost, c.profit], [3, 4, 5, 6, 7, 8]); }),
      row(['Cəmi', '', '', '', cur.pRev, cur.deductions, cur.payout, cur.cost, cur.grossProfit], [4, 5, 6, 7, 8])) : h('p', { class: 'empty' }, 'Yoxdur.')),
    sec('Xərclər', d.expenses.length ? table(['Tarix', 'Növ', 'Təsvir', 'Məbləğ'], [3],
      d.expenses.map((e) => row([fmtDate(e.date), e.type, e.description || '—', e.amount], [3])), row(['Cəmi', '', '', cur.expenses], [3])) : h('p', { class: 'empty' }, 'Bu dövrdə xərc yoxdur.')),
    d.open.length ? sec('Pulu hələ köçməyən sifarişlər (təxmini)', table(['Sifariş', 'Məhsul', 'Status', 'Satış', 'Köçəcək ≈', 'Qazanc ≈'], [3, 4, 5],
      d.open.map((s) => { const c = saleCalc(s); return row([fmtDate(s.date), c.product.name || '', s.status, c.revenue, c.payout, c.profit], [3, 4, 5]); }),
      row(['Cəmi', '', '', round2(d.open.reduce((t, s) => t + saleCalc(s).revenue, 0)), openPay, round2(d.open.reduce((t, s) => t + saleCalc(s).profit, 0))], [3, 4, 5]))) : null,
    h('footer', null, h('span', null, 'Mənfəət yalnız pulu hesaba köçmüş satışlardan, köçmə tarixinə görə hesablanır. Marja = xalis qazanc ÷ hesaba köçən.'), h('span', null, name)));
}
function printReport(d) {
  const root = h('div', { id: 'print-root' }, reportHTML(d));
  document.getElementById('print-root')?.remove();
  document.body.append(root); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); root.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  const old = document.title; document.title = `EloriaStore-hesabat-${d.r.from === '0000-01-01' ? 'butun' : d.r.from.slice(0, 7)}`;
  setTimeout(() => { window.print(); document.title = old; }, 50);
}
function reportCSV(d) {
  const esc = (v) => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const dec = (n) => n == null ? '' : String(round2(n)).replace('.', ',');
  const pc = (m) => m == null ? '' : String(Math.round(m * 1000) / 10).replace('.', ',') + '%';
  const { cur, r } = d;
  const rows = [['EloriaStore — satış və mənfəət hesabatı'], ['Dövr', r.label], ['Hazırlanıb', fmtDate(localISO())], [],
    ['MƏNFƏƏT HESABI'], ['Satış qiyməti (' + cur.paidCount + ' sifariş)', dec(cur.pRev)], ['Birmarket tutub', dec(-cur.deductions)], ['Gəlir (hesaba köçən)', dec(cur.payout)], ['Satılan malın alış dəyəri', dec(-cur.cost)],
    ['Satışdan qazanc', dec(cur.grossProfit)], ...cur.expByType.map(([t, v]) => ['Xərc: ' + t, dec(-v)]), ['Xalis mənfəət', dec(cur.net)], ['Real marja (köçənə görə)', pc(cur.margin)], [],
    ['PUL AXINI'], ['Birmarket-dən daxil olan', dec(cur.payout - cur.directIn)], ['Əldən satışdan', dec(cur.directIn)], ['Mal alışına çıxan', dec(-cur.stockSpend)], ['Xərclərə çıxan', dec(-cur.expenses)], ['Pulun dəyişməsi', dec(d.cashNet)], [],
    ['MƏHSULLAR ÜZRƏ'], ['SKU', 'Məhsul', 'Say', 'Satış', 'Tutulma', 'Köçən', 'Alış dəyəri', 'Xalis qazanc', 'Real marja', 'Plan marja'],
    ...d.products.map((o) => [o.p.sku, o.p.name, o.qty, dec(o.rev), dec(o.ded), dec(o.paid), dec(o.cost), dec(o.profit), pc(o.margin), pc(o.plan)]), [],
    ['PULU KÖÇMÜŞ SATIŞLAR'], ['Sifariş tarixi', 'Köçmə tarixi', 'Məhsul', 'Say', 'Satış', 'Tutulma', 'Köçən', 'Alış', 'Qazanc'],
    ...d.paid.map((s) => { const c = saleCalc(s); return [fmtDate(s.date), isDirect(s) ? 'əldən' : fmtDate(s.payout_date), c.product.name, s.qty, dec(c.revenue), dec(c.ded), dec(c.payout), dec(c.cost), dec(c.profit)]; }), [],
    ['XƏRCLƏR'], ['Tarix', 'Növ', 'Təsvir', 'Məbləğ'], ...d.expenses.map((e) => [fmtDate(e.date), e.type, e.description, dec(e.amount)]), [],
    ['PULU HƏLƏ KÖÇMƏYƏN (TƏXMİNİ)'], ['Sifariş tarixi', 'Məhsul', 'Status', 'Satış', 'Köçəcək', 'Qazanc'],
    ...d.open.map((s) => { const c = saleCalc(s); return [fmtDate(s.date), c.product.name, s.status, dec(c.revenue), dec(c.payout), dec(c.profit)]; })];
  const csv = '\ufeff' + rows.map((x) => x.map(esc).join(';')).join('\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `hesabat-${r.from === '0000-01-01' ? 'butun' : r.from.slice(0, 7)}.csv` });
  document.body.append(a); a.click(); a.remove();
}
function payoutSummary() {
  const list = S.sales.filter(awaitingPayout).map((s) => ({ s, pi: payoutInfo(s), c: saleCalc(s) }));
  return {
    count: list.length, amount: round2(list.reduce((t, x) => t + x.c.payout, 0)),
    overdue: list.filter((x) => x.pi.left < 0), next: list.slice().sort((a, b) => a.pi.due.localeCompare(b.pi.due))[0] || null
  };
}
function delta(cur, prev) {
  if (prev == null || !prev) return null;
  const d = (cur - prev) / Math.abs(prev);
  return h('span', { class: 'delta ' + (d >= 0 ? 'up' : 'down') }, (d >= 0 ? '↑ ' : '↓ ') + pct(Math.abs(d)));
}

/* ---------- Panel ---------- */
// time buckets for the small KPI lines: days of the period up to today (months for "all", last 7 days for "today")
function sparkKeys(r) {
  const today = localISO();
  if (S.period === 'all') { const ks = []; const d = new Date(); for (let i = 11; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); ks.push(localISO(x).slice(0, 7)); } return { keys: ks, month: true }; }
  let from = S.period === 'today' ? addDays(today, -6) : r.from; const to = r.to < today ? r.to : today;
  const ks = []; for (let d = from; d <= to; d = addDays(d, 1)) ks.push(d);
  return { keys: ks.length > 1 ? ks : [addDays(to, -1), to], month: false };
}
function sparkSeries(r) {
  const { keys, month } = sparkKeys(r);
  const k = (iso) => (month ? String(iso).slice(0, 7) : String(iso).slice(0, 10));
  const idx = new Map(keys.map((x, i) => [x, i]));
  const rev = keys.map(() => 0), ord = keys.map(() => 0), net = keys.map(() => 0);
  for (const s of S.sales) {
    if (!VOID.includes(s.status) && idx.has(k(s.date))) { const i = idx.get(k(s.date)); rev[i] += saleCalc(s).revenue; ord[i]++; }
    if (isPaid(s) && idx.has(k(s.payout_date))) net[idx.get(k(s.payout_date))] += saleCalc(s).profit;
  }
  for (const e of S.expenses) if (idx.has(k(e.date))) net[idx.get(k(e.date))] -= e.amount;
  return { rev, ord, net };
}
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, a = {}) => { const e = document.createElementNS(SVGNS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
function sparkline(vals, color) {
  const W = 96, H = 40, n = vals.length, max = Math.max(...vals), min = Math.min(0, ...vals), span = (max - min) || 1;
  const pts = vals.map((v, i) => [(i / Math.max(1, n - 1)) * W, H - 3 - ((v - min) / span) * (H - 8)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const id = 'sg' + Math.random().toString(36).slice(2, 8);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'pd-spark', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  const g = svgEl('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(svgEl('stop', { offset: '0', 'stop-color': color, 'stop-opacity': '.35' }), svgEl('stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' }));
  const defs = svgEl('defs'); defs.append(g);
  svg.append(defs, svgEl('path', { d: line + ` L${W} ${H} L0 ${H} Z`, fill: `url(#${id})` }), svgEl('path', { d: line, fill: 'none', stroke: color, 'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  return svg;
}
// sales per day over the last N days, as an area line
function dynamicsChart(days) {
  const today = localISO(), keys = [];
  for (let i = days - 1; i >= 0; i--) keys.push(addDays(today, -i));
  const idx = new Map(keys.map((x, i) => [x, i]));
  const vals = keys.map(() => 0), cnt = keys.map(() => 0);
  for (const s of S.sales) if (!VOID.includes(s.status) && idx.has(s.date)) { const i = idx.get(s.date); vals[i] = round2(vals[i] + saleCalc(s).revenue); cnt[i]++; }
  const raw = Math.max(1, ...vals);
  const mag = Math.pow(10, Math.floor(Math.log10(raw / 4)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((st) => st * 4 >= raw), ticks = Math.ceil(raw / step), max = step * ticks;
  const vw = window.innerWidth || 600;
  const W = Math.round(vw >= 1100 ? Math.min(760, (Math.min(vw - 240, 1240) - 64) * 0.63 - 40) : vw >= 900 ? (vw - 240 - 64) - 40 : Math.max(300, vw - 64));
  const H = Math.round(Math.max(190, Math.min(250, W * 0.36))), padL = 44, padR = 12, padB = 24, padT = 14;
  const x = (i) => padL + (i / Math.max(1, keys.length - 1)) * (W - padL - padR);
  const y = (v) => H - padB - (v / max) * (H - padB - padT);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Satış dinamikası' });
  for (let i = 0; i <= ticks; i++) {
    const v = step * i; svg.append(svgEl('line', { x1: padL, x2: W - padR, y1: y(v), y2: y(v), class: 'gridline' }));
    const t = svgEl('text', { x: padL - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'axis' }); t.textContent = (v >= 1000 ? (v / 1000).toLocaleString('az') + 'k' : String(Math.round(v * 10) / 10).replace('.', ',')) + ' ₼'; svg.append(t);
  }
  const every = Math.ceil(keys.length / (W < 420 ? 5 : 8));
  keys.forEach((k, i) => { if (i % every === 0 || i === keys.length - 1) { if (i !== keys.length - 1 && keys.length - 1 - i < every / 2) return; const t = svgEl('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === keys.length - 1 ? 'end' : 'middle', class: 'axis' }); t.textContent = k.slice(8) + '.' + k.slice(5, 7); svg.append(t); } });
  const pts = vals.map((v, i) => [x(i), y(v)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const g = svgEl('linearGradient', { id: 'dyng', x1: 0, y1: 0, x2: 0, y2: 1 });
  g.append(svgEl('stop', { offset: '0', 'stop-color': 'var(--primary)', 'stop-opacity': '.28' }), svgEl('stop', { offset: '1', 'stop-color': 'var(--primary)', 'stop-opacity': '0' }));
  const defs = svgEl('defs'); defs.append(g); svg.append(defs);
  svg.append(svgEl('path', { d: line + ` L${x(keys.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z`, fill: 'url(#dyng)' }));
  svg.append(svgEl('path', { d: line, fill: 'none', stroke: 'var(--primary)', 'stroke-width': '2.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  if (keys.length <= 31) pts.forEach((p, i) => { if (vals[i]) svg.append(svgEl('circle', { cx: p[0], cy: p[1], r: 4, fill: 'var(--card)', stroke: 'var(--primary)', 'stroke-width': '2.5' })); });
  const wrap = h('div', { class: 'chart pd-chart' });
  const tip = h('div', { class: 'chart-tip hidden' });
  const dot = svgEl('circle', { r: 5.5, fill: 'var(--primary)', stroke: 'var(--card)', 'stroke-width': '2.5', class: 'hidden' }); svg.append(dot);
  const slot = (W - padL - padR) / Math.max(1, keys.length - 1);
  keys.forEach((k, i) => {
    const hit = svgEl('rect', { x: x(i) - slot / 2, width: slot, y: 0, height: H - padB, fill: 'transparent' });
    const show = () => {
      tip.textContent = `${fmtDate(k)}: ${money(vals[i])}` + (cnt[i] ? ` · ${cnt[i]} sifariş` : '');
      tip.style.left = (x(i) / W * 100) + '%'; tip.style.top = (y(vals[i]) / H * 100) + '%'; tip.classList.remove('hidden');
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(vals[i])); dot.classList.remove('hidden');
    };
    hit.addEventListener('pointerenter', show); hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', () => { tip.classList.add('hidden'); dot.classList.add('hidden'); });
    svg.append(hit);
  });
  wrap.append(svg, tip);
  return { el: wrap, total: round2(vals.reduce((t, v) => t + v, 0)), orders: cnt.reduce((t, v) => t + v, 0) };
}
// where the money from paid sales went: profit, goods, Birmarket, expenses
function moneySplitCard(cur) {
  const base = cur.pRev;
  const parts = [
    ['Mənfəət', Math.max(0, cur.net), 'var(--primary)'],
    ['Mal alışı', cur.cost, '#3b82f6'],
    ['Birmarket', cur.deductions, '#f59e0b'],
    ['Xərclər', cur.expenses, '#8b5cf6']
  ].filter((p) => p[1] > 0);
  const tot = parts.reduce((t, p) => t + p[1], 0);
  const card = h('div', { class: 'card pd-card pd-split' }, h('div', { class: 'pd-h' }, h('span', null, 'Gəlir hara gedir?'), h('button', { class: 'link small', onclick: openReportSheet }, 'Ətraflı bax →')));
  if (!tot) { card.append(h('div', { class: 'empty' }, 'Bu dövrdə pulu köçmüş satış yoxdur.')); return card; }
  const R = 52, C = 2 * Math.PI * R; let off = 0;
  const svg = svgEl('svg', { viewBox: '0 0 140 140', class: 'pd-donut-svg', 'aria-hidden': 'true' });
  svg.append(svgEl('circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: 'var(--bg)', 'stroke-width': 18 }));
  for (const [, v, col] of parts) {
    const len = v / tot * C, gap = parts.length > 1 ? Math.min(3, len / 3) : 0;
    svg.append(svgEl('circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: col, 'stroke-width': 18, 'stroke-dasharray': `${Math.max(0.01, len - gap)} ${C}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 70 70)' }));
    off += len;
  }
  const loss = cur.net < 0;
  card.append(h('div', { class: 'pd-split-body' },
    h('div', { class: 'pd-donut' }, svg, h('div', { class: 'pd-donut-c' }, h('b', { class: 'num' }, money(base)), h('span', null, 'köçən satış'))),
    h('div', { class: 'pd-legend' },
      parts.map(([k, v, col]) => h('div', { class: 'pd-leg' }, h('i', { style: 'background:' + col }), h('span', null, k), h('b', { class: 'num' }, money(v)), h('em', { class: 'num' }, Math.round(v / tot * 100) + '%'))),
      loss ? h('div', { class: 'pd-leg loss' }, h('i'), h('span', null, 'Ziyan'), h('b', { class: 'num' }, money(cur.net)), h('em')) : null)));
  return card;
}
function viewPanel() {
  const r = periodRange();
  const cur = summarize(r);
  const prev = r.prev ? summarize(r.prev) : null;
  const months = monthOptions();
  const pval = S.period === 'custom' ? 'm:' + S.customMonth : S.period;
  const periodSel = h('label', { class: 'pd-period' }, icon('calendar'),
    select([['today', 'Bu gün'], ['week', 'Bu həftə'], ['month', 'Bu ay'], ['all', 'Bütün dövr'], ...months.map(([v, l]) => ['m:' + v, l])], pval, {
      'aria-label': 'Dövr', onchange: (e) => { const v = e.target.value; if (v.startsWith('m:')) { S.period = 'custom'; S.customMonth = v.slice(2); } else S.period = v; render(); } }));
  const head = h('div', { class: 'pd-top' },
    h('div', { class: 'pd-title' }, h('h1', null, 'Panel'), h('div', { class: 'small muted' }, 'Mağazanın ümumi göstəriciləri · ' + r.label)),
    h('div', { class: 'pd-tools' }, periodSel));

  const installCard = S.installPrompt ? h('div', { class: 'card install-card', style: 'margin-bottom:16px' },
    logoMark('width:40px;height:40px;border-radius:12px'),
    h('div', { style: 'flex:1' }, h('div', { style: 'font-weight:700' }, 'Ana ekrana əlavə et'), h('div', { class: 'small muted' }, 'Tətbiq kimi bir toxunuşla aç.')),
    h('button', { class: 'btn primary sm', onclick: async () => { S.installPrompt.prompt(); await S.installPrompt.userChoice; S.installPrompt = null; render(); } }, 'Əlavə et')) : null;

  // 1) four headline cards
  const sp = sparkSeries(r);
  const stock = S.products.filter((p) => !p.archived);
  const inv = invTotals(stock);
  const stat = (ic, cls, label, value, dl, sub, line, color, onclick) => h('button', { class: 'card pd-stat', onclick },
    h('span', { class: 'pd-ic ' + cls }, icon(ic)),
    h('div', { class: 'pd-stat-main' }, h('span', { class: 'pd-stat-l' }, label), h('b', { class: 'num' + (String(value).startsWith('-') ? ' neg' : '') }, value), h('div', { class: 'pd-stat-sub' }, dl, sub ? h('span', null, sub) : null)),
    line ? sparkline(line, color) : null);
  const ns = netSales(r);
  const kpis = h('div', { class: 'pd-kpis' },
    stat('trend', 'teal', 'Xalis satış', money(ns.net), prev ? delta(ns.net, netSales(r.prev).net) : null, 'ümumi ' + money(ns.gross) + (ns.pendN ? ` · ${ns.pendN} gözləyir` : ''), sp.rev, '#14b8a6', () => { S.orderFilter = 'all'; go('orders'); }),
    stat('wallet', 'teal', 'Xalis mənfəət', money(cur.net), prev ? delta(cur.net, prev.net) : null, 'marja ' + pct(cur.margin), sp.net, '#14b8a6', openReportSheet),
    stat('orders', 'blue', 'Sifariş sayı', intf(cur.orders), prev ? delta(cur.orders, prev.orders) : null, cur.pendingCount ? cur.pendingCount + ' yolda' : null, sp.ord, '#3b82f6', () => { S.orderFilter = 'all'; go('orders'); }),
    stat('box', 'violet', 'Anbar dəyəri', money(inv.st.cost), null, intf(inv.st.units) + ' əd. · +' + inv.od.n + ' sifarişlə', null, null, () => go('stock')));

  // 2) warnings that need action
  const over = cur.overcharged, ps = payoutSummary(), exp = expectedSummary();
  const alert = (cls, text, onclick) => h('button', { class: 'alert-row ' + cls, onclick: onclick || null, disabled: onclick ? null : true }, h('span', { class: 'adot' }), h('span', { class: 'atext' }, text), onclick ? icon('chev') : null);
  const alerts = [
    ps.overdue.length ? alert('bad', `${ps.overdue.length} sifarişin pulu ${payoutDays()} iş günündə köçməyib (${money(ps.overdue.reduce((t, x) => t + x.c.payout, 0))})`, () => { S.orderFilter = 'awaiting'; go('orders'); }) : null,
    over.length ? alert('warn', `Birmarket ${over.length} sifarişdə tarifdən artıq tutub (${money(over.reduce((t, s) => t + saleCalc(s).over, 0))})`) : null
  ].filter(Boolean);

  // 3) sales over time
  const days = S.dynDays || 30;
  const dyn = dynamicsChart(days);
  const dynCard = h('div', { class: 'card pd-card pd-dyn' },
    h('div', { class: 'pd-h' }, h('span', null, icon('trend'), 'Satış dinamikası'),
      h('div', { class: 'pd-seg' }, [7, 30, 90].map((d) => h('button', { class: days === d ? 'active' : '', onclick: () => { S.dynDays = d; render(); } }, d + ' gün')))),
    h('div', { class: 'small muted pd-dyn-sum' }, `Son ${days} gündə ${money(dyn.total)} · ${dyn.orders} sifariş`),
    dyn.el);

  // 4) stock warnings
  const low = stock.filter((p) => ['Bitib', 'Azalır'].includes(stockStatus(p).label)).sort((a, b) => stockOf(a) - stockOf(b) || soldIn(b.id, 30) - soldIn(a.id, 30));
  const stockCard = h('div', { class: 'card pd-card' },
    h('div', { class: 'pd-h' }, h('span', null, h('span', { class: 'pd-warn-ic' }, '!'), 'Anbar xəbərdarlığı'), h('button', { class: 'link small', onclick: () => { S.stockTab = 'out'; go('stock'); } }, 'Hamısı →')),
    low.length ? h('div', { class: 'pd-rows' }, low.slice(0, 3).map((p) => { const st = Math.max(0, stockOf(p)); return h('button', { class: 'pd-srow', onclick: () => openProductDetail(p) },
      productAvatar(p), h('div', { class: 'pd-srow-m' }, h('div', { class: 'pd-name' }, p.name), h('span', { class: 'pill ' + (st ? 'warn' : 'bad') }, st ? `Qalıq: ${st} ədəd` : 'Bitib')),
      h('span', { class: 'pd-tag ' + (st ? 'warn' : 'bad') }, st ? 'Az qalıq' : 'Təcili!')); }),
      low.length > 3 ? h('div', { class: 'small muted', style: 'margin-top:6px' }, `və daha ${low.length - 3} məhsul`) : null)
      : h('div', { class: 'empty' }, 'Bitən və ya azalan mal yoxdur 👍'));

  // 5) money still to come from Birmarket
  const got = cur.payout, all = round2(got + exp.payout);
  const payCard = h('button', { class: 'card pd-card pd-pay', onclick: () => { S.orderFilter = 'awaiting'; S.orderMonth = 'all'; go('orders'); } },
    h('div', { class: 'pd-h' }, h('span', null, icon('cash'), 'Gözlənilən köçürmə'), h('span', { class: 'link small' }, 'Hamısı →')),
    h('div', { class: 'pd-pay-body' },
      h('div', null, h('b', { class: 'num pd-big' }, money(exp.payout)), h('div', { class: 'small muted' }, exp.count ? `${exp.count} sifariş · qazanc ≈ ${money(exp.profit)}` : 'Açıq sifariş yoxdur')),
      h('div', { class: 'pd-pay-bar' }, h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${all ? Math.max(3, got / all * 100) : 0}%` })),
        h('div', { class: 'small num' }, h('span', null, money(got) + ' köçüb'), h('span', { class: 'muted' }, money(exp.payout) + ' gözlənilir')))));

  // 6) best sellers of the period
  const best = [...S.sales.filter((s) => inRange(s.date, r) && !VOID.includes(s.status)).reduce((m, s) => {
    const c = saleCalc(s), o = m.get(s.product_id) || { p: c.product, qty: 0, rev: 0 }; o.qty += s.qty; o.rev = round2(o.rev + c.revenue); return m.set(s.product_id, o);
  }, new Map()).values()].sort((a, b) => b.rev - a.rev).slice(0, 6);
  const bmax = best[0]?.rev || 1;
  const bestCard = h('div', { class: 'card pd-card' },
    h('div', { class: 'pd-h' }, h('span', null, icon('box'), 'Ən çox satılan məhsullar'), h('button', { class: 'link small', onclick: () => go('products') }, 'Hamısı →')),
    best.length ? h('div', { class: 'pd-rows' }, best.map((o, i) => h('button', { class: 'pd-brow', onclick: () => o.p.id && openProductDetail(o.p) },
      h('span', { class: 'pd-rank' }, i + 1), productAvatar(o.p),
      h('div', { class: 'pd-brow-m' }, h('div', { class: 'pd-name' }, o.p.name || 'məhsul'), h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(4, o.rev / bmax * 100)}%` })), h('span', { class: 'small muted' }, o.qty + ' ədəd')),
      h('b', { class: 'num' }, money(o.rev))))) : h('div', { class: 'empty' }, 'Bu dövrdə satış yoxdur.'));

  // 7) categories
  const cm = new Map();
  for (const s of S.sales) {
    if (!inRange(s.date, r) || VOID.includes(s.status)) continue;
    const c = saleCalc(s), k = c.product.category || 'Digər', o = cm.get(k) || { rev: 0, qty: 0, n: 0, profit: 0 };
    o.rev = round2(o.rev + c.revenue); o.qty += s.qty; o.n++; o.profit = round2(o.profit + c.profit); cm.set(k, o);
  }
  const crows = [...cm.entries()].sort((a, b) => b[1].rev - a[1].rev), ctot = crows.reduce((t, [, o]) => t + o.rev, 0) || 1, cmax = crows[0]?.[1].rev || 1;
  const CCOL = ['var(--primary)', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981', '#64748b'];
  const catCard = h('div', { class: 'card pd-card pd-cats' },
    h('div', { class: 'pd-h' }, h('span', null, icon('vlist'), 'Kateqoriyalar üzrə satış'), h('span', { class: 'small muted', style: 'font-weight:500' }, r.label + ' · ' + money(round2(ctot === 1 && !crows.length ? 0 : ctot)))),
    crows.length ? h('div', null,
      h('div', { class: 'pd-cat pd-cat-h' }, h('span', null, 'Kateqoriya'), h('span'), h('span', null, 'Satış'), h('span', { class: 'pd-hide-s' }, 'Qazanc'), h('span', null, 'Pay')),
      crows.map(([k, o], i) => h('div', { class: 'pd-cat' },
        h('div', { class: 'pd-cat-n' }, h('i', { style: 'background:' + CCOL[i % CCOL.length] }), h('div', null, h('b', null, k), h('em', null, `${o.n} sifariş · ${o.qty} əd.`))),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(2, o.rev / cmax * 100)}%;background:${CCOL[i % CCOL.length]}` })),
        h('b', { class: 'num' }, money(o.rev)),
        h('span', { class: 'num pd-hide-s', style: 'color:' + (o.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, (o.profit >= 0 ? '+' : '') + money(o.profit)),
        h('span', { class: 'num muted' }, Math.round(o.rev / ctot * 100) + '%')))) : h('div', { class: 'empty' }, 'Bu dövrdə satış yoxdur.'));

  // 8) latest orders
  const recent = S.sales.slice(0, 6);
  const recentCard = h('div', { class: 'card pd-card pd-recent' },
    h('div', { class: 'pd-h' }, h('span', null, icon('orders'), 'Son sifarişlər'), h('button', { class: 'link small', onclick: () => { S.orderFilter = 'all'; go('orders'); } }, 'Hamısı →')),
    recent.length ? h('div', { class: 'pd-table' },
      h('div', { class: 'pd-tr pd-th' }, h('span', null, 'Məhsul'), h('span', { class: 'pd-hide-s' }, 'Tarix'), h('span', null, 'Status'), h('span', null, 'Məbləğ')),
      recent.map((s) => { const c = saleCalc(s); return h('button', { class: 'pd-tr', onclick: () => openSaleDetail(s) },
        h('span', { class: 'pd-td-p' }, h('b', null, (c.product.name || 'Silinmiş məhsul') + (s.qty > 1 ? ' × ' + s.qty : '')), h('em', { class: 'pd-show-s num' }, fmtDate(s.date))),
        h('span', { class: 'pd-hide-s num muted' }, fmtDate(s.date)),
        h('span', null, isDirect(s) && !VOID.includes(s.status) ? h('span', { class: 'pill direct' }, 'Əldən') : statusPill(s.status)),
        h('b', { class: 'num' }, money(c.revenue))); })) : h('div', { class: 'empty' }, 'Hələ satış yoxdur.'));

  return h('div', { class: 'pd' },
    head, installCard, kpis,
    alerts.length ? h('div', { class: 'card alerts pd-alerts' }, alerts) : null,
    h('div', { class: 'pd-grid' },
      h('div', { class: 'pd-col' },
        h('div', { class: 'q1' }, dynCard),
        h('div', { class: 'pd-pair q5' }, moneySplitCard(cur), cashCard()),
        h('div', { class: 'q9' }, recentCard)),
      h('div', { class: 'pd-col' },
        h('div', { class: 'q3' }, stockCard),
        h('div', { class: 'q2' }, payCard),
        h('div', { class: 'q6' }, bestCard))),
    h('div', { class: 'pd-bottom' }, catCard));
}
function monthOptions() {
  const set = new Set(S.sales.map((s) => s.date.slice(0, 7)));
  set.add(localISO().slice(0, 7));
  return [...set].sort().reverse().map((ym) => { const [y, m] = ym.split('-'); return [ym, MONTHS[Number(m) - 1] + ' ' + y]; });
}
function openLowStock(list) {
  openSheet('Bitən və azalan məhsullar', h('div', { class: 'list' }, list.map((p) => productItem(p))));
}
function salesChart(r) {
  const valid = S.sales.filter((s) => !VOID.includes(s.status));
  let buckets = [];
  if (S.period === 'all') {
    const keys = [...new Set(valid.map((s) => s.date.slice(0, 7)))].sort();
    if (!keys.length) return h('div', { class: 'empty' }, 'Hələ satış yoxdur.');
    let [y, m] = keys[0].split('-').map(Number); const [ly, lm] = localISO().slice(0, 7).split('-').map(Number);
    while (y < ly || (y === ly && m <= lm)) { const k = y + '-' + String(m).padStart(2, '0'); buckets.push({ key: k, label: MONTHS[m - 1].slice(0, 3) }); m++; if (m > 12) { m = 1; y++; } }
    buckets = buckets.slice(-12);
  } else {
    let d = r.from; const end = r.to;
    while (d <= end) { buckets.push({ key: d, label: d.slice(8) + '.' + d.slice(5, 7) }); d = addDays(d, 1); }
  }
  for (const b of buckets) {
    const ss = valid.filter((s) => (S.period === 'all' ? s.date.slice(0, 7) : s.date) === b.key);
    b.del = round2(ss.filter((s) => s.status === 'Çatdırıldı').reduce((t, s) => t + saleCalc(s).revenue, 0));
    b.pen = round2(ss.filter((s) => PENDING.includes(s.status)).reduce((t, s) => t + saleCalc(s).revenue, 0));
    b.n = ss.length;
  }
  const raw = Math.max(1, ...buckets.map((b) => b.del + b.pen));
  const mag = Math.pow(10, Math.floor(Math.log10(raw / 4)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((st) => st * 4 >= raw);
  const ticks = Math.ceil(raw / step), max = step * ticks;
  // size the drawing to the card so axis text stays ~11px on a phone as on a computer
  const vw = window.innerWidth || 600;
  const W = Math.round(Math.max(300, Math.min(600, vw >= 900 ? (Math.min(vw - 240, 1024) - 120) / 2 : vw - 64))), H = Math.round(W * 0.42), padL = 34, padB = 22, padT = 8;
  const bw = (W - padL) / buckets.length;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Satış qrafiki');
  const mk = (tag, a) => { const e = document.createElementNS(ns, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const y = (v) => H - padB - (v / max) * (H - padB - padT);
  for (let i = 0; i <= ticks; i++) {
    const v = step * i, yy = y(v);
    svg.append(mk('line', { x1: padL, x2: W, y1: yy, y2: yy, class: 'gridline' }));
    const t = mk('text', { x: padL - 6, y: yy + 4, 'text-anchor': 'end', class: 'axis' }); t.textContent = v >= 1000 ? (v / 1000).toLocaleString('az') + 'k' : String(Math.round(v * 10) / 10).replace('.', ','); svg.append(t);
  }
  const every = Math.ceil(buckets.length / 10);
  const wrap = h('div', { class: 'chart' });
  const tip = h('div', { class: 'chart-tip hidden' });
  buckets.forEach((b, i) => {
    const x = padL + i * bw, w = Math.max(2, bw * 0.68), xo = x + (bw - w) / 2;
    if (b.del) svg.append(mk('rect', { x: xo, width: w, y: y(b.del), height: y(0) - y(b.del), rx: Math.min(3, w / 4), fill: 'var(--primary)' }));
    if (b.pen) svg.append(mk('rect', { x: xo, width: w, y: y(b.del + b.pen), height: y(b.del) - y(b.del + b.pen), rx: Math.min(3, w / 4), fill: 'var(--pending)' }));
    if (i % every === 0) { const t = mk('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', class: 'axis' }); t.textContent = b.label; svg.append(t); }
    const hit = mk('rect', { x, width: bw, y: 0, height: H - padB, fill: 'transparent' });
    const show = () => {
      tip.textContent = `${S.period === 'all' ? b.label : fmtDate(b.key)}: ${money(b.del + b.pen)} · ${b.n} sifariş`;
      tip.style.left = ((x + bw / 2) / W * 100) + '%'; tip.style.top = (y(b.del + b.pen) / H * 100) + '%'; tip.classList.remove('hidden');
    };
    hit.addEventListener('pointerenter', show); hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', () => tip.classList.add('hidden'));
    svg.append(hit);
  });
  wrap.append(svg, tip);
  return wrap;
}
// money that actually came in during a period (payouts recorded + hand sales) and how Birmarket's cut splits
function netSales(r) {
  const o = { gross: 0, bm: 0, direct: 0, ded: 0, comm: 0, pay: 0, over: 0, n: 0, bmN: 0, dN: 0 };
  for (const s of S.sales) {
    if (!isPaid(s) || !inRange(s.payout_date, r)) continue;
    const c = saleCalc(s);
    o.gross += c.revenue; o.n++;
    if (isDirect(s)) { o.direct += c.revenue; o.dN++; continue; }
    o.bm += c.revenue; o.bmN++; o.ded += c.ded; o.over += c.over;
    o.comm += c.revenue * (Number(c.product.commission_pct) || 0) / 100; o.pay += c.revenue * (fees()[s.payment_method] ?? 1.5) / 100;
  }
  for (const k of ['gross', 'bm', 'direct', 'ded', 'comm', 'pay', 'over']) o[k] = round2(o[k]);
  o.del = round2(o.ded - o.comm - o.pay);
  o.net = round2(o.gross - o.ded);
  const open = S.sales.filter((s) => !VOID.includes(s.status) && !isPaid(s) && s.date <= r.to);
  o.pendN = open.length; o.pend = round2(open.reduce((t, s) => t + saleCalc(s).revenue, 0));
  return o;
}
function periodPicker() {
  const months = monthOptions();
  const pval = S.period === 'custom' ? 'm:' + S.customMonth : S.period;
  return h('label', { class: 'pd-period' }, icon('calendar'),
    select([['today', 'Bu gün'], ['week', 'Bu həftə'], ['month', 'Bu ay'], ['all', 'Bütün dövr'], ...months.map(([v, l]) => ['m:' + v, l])], pval, {
      'aria-label': 'Dövr', onchange: (e) => { const v = e.target.value; if (v.startsWith('m:')) { S.period = 'custom'; S.customMonth = v.slice(2); } else S.period = v; render(); } }));
}
/* ---------- Report (Hesabat): money in, money out ---------- */
function viewReport() {
  const r = periodRange(), cur = summarize(r), o = netSales(r);
  const pc = (v, base) => base ? (Math.round(v / base * 1000) / 10).toString().replace('.', ',') + '%' : '0%';
  const taxPaid = round2(S.expenses.filter((e) => e.type === 'Vergi' && inRange(e.date, r)).reduce((t, e) => t + e.amount, 0));
  const otherExp = round2(cur.expenses - taxPaid);
  const outTot = round2(cur.cost + cur.expenses), res = round2(o.net - outTot), pre = round2(res + taxPaid);
  const taxDue = round2(o.gross * taxPct() / 100);
  const cell = (cls, label, value, sub) => h('div', { class: 'ns-cell ' + cls }, h('span', { class: 'ns-l' }, label), h('b', { class: 'num' }, value), h('span', { class: 'ns-s' }, sub));
  const op = (t) => h('span', { class: 'ns-op', 'aria-hidden': 'true' }, t);
  const top = h('div', { class: 'card pd-card' },
    h('div', { class: 'ns-eq' },
      cell('', 'Xalis gəliş', money(o.net), 'hesaba və kassaya gələn'),
      op('−'),
      cell('bad', 'Çıxış', money(outTot), taxPaid ? 'mal alışı, xərclər, vergi' : 'mal alışı və xərclər'),
      op('='),
      cell(res >= 0 ? 'ok' : 'bad neg', 'Xalis mənfəət', money(res), o.net ? 'marja ' + pc(res, o.net) : 'gəliş yoxdur')));
  // rows: label, sub, amount
  const line = (label, sub, v, cls) => h('div', { class: 'rp-line' + (cls ? ' ' + cls : '') },
    h('div', { class: 'rp-ln' }, h('span', null, label), sub ? h('em', null, sub) : null), h('b', { class: 'num' }, money(v)));
  const dot = (c) => h('i', { class: 'rp-dot', style: 'background:' + c });
  const sub = (color, label, v, base) => h('div', { class: 'rp-line rp-sub' },
    h('div', { class: 'rp-ln' }, h('span', null, dot(color), label)), h('span', { class: 'num muted' }, pc(v, base)), h('b', { class: 'num' }, money(-v)));
  const inCard = h('div', { class: 'card pd-card rp-card' },
    h('div', { class: 'pd-h' }, h('span', null, h('span', { class: 'rp-badge in' }, '↓'), 'Gəliş'), h('span', { class: 'small muted', style: 'font-weight:500' }, o.n + ' satış')),
    line('Ümumi satış', 'müştərilərin ödədiyi', o.gross),
    h('div', { class: 'rp-line rp-sub' }, h('div', { class: 'rp-ln' }, h('span', null, dot('var(--primary)'), `Birmarket · ${o.bmN}`)), h('span', { class: 'num muted' }, pc(o.bm, o.gross)), h('b', { class: 'num' }, money(o.bm))),
    h('div', { class: 'rp-line rp-sub' }, h('div', { class: 'rp-ln' }, h('span', null, dot('#10b981'), `Əldən · ${o.dN}`)), h('span', { class: 'num muted' }, pc(o.direct, o.gross)), h('b', { class: 'num' }, money(o.direct))),
    line('Birmarket tutulması', o.bm ? pc(o.ded, o.bm) + ' Birmarket satışının' : 'tutulma yoxdur', -o.ded, 'neg'),
    sub('#8b5cf6', 'Komissiya', o.comm, o.bm), sub('#3b82f6', 'Ödəniş haqqı', o.pay, o.bm), sub('#f59e0b', 'Çatdırılma', o.del, o.bm),
    h('div', { class: 'rp-total' }, h('span', null, 'Xalis gəliş'), h('b', { class: 'num' }, money(o.net))));
  const exps = cur.expByType;
  const outCard = h('div', { class: 'card pd-card rp-card' },
    h('div', { class: 'pd-h' }, h('span', null, h('span', { class: 'rp-badge out' }, '↑'), 'Çıxış'), h('span', { class: 'small muted', style: 'font-weight:500' }, (exps.length ? exps.reduce((t, [, v]) => t, 0) : '') + '')),
    line('Satılan malın alış dəyəri', `${cur.paidCount} satışın malı`, -cur.cost, 'neg'),
    line('Xərclər', exps.filter(([k]) => k !== 'Vergi').length ? exps.filter(([k]) => k !== 'Vergi').length + ' növ' : 'bu dövrdə xərc yoxdur', -otherExp, 'neg'),
    exps.filter(([k]) => k !== 'Vergi').map(([k, v]) => sub('#64748b', k, v, otherExp)),
    line('Vergi', taxPaid ? 'ödənilib' : 'bu dövrdə ödənilməyib', -taxPaid, 'neg'),
    h('div', { class: 'rp-fill' }),
    h('div', { class: 'rp-total out' }, h('span', null, 'Cəmi çıxış'), h('b', { class: 'num' }, money(-outTot))));
  outCard.querySelector('.pd-h > span:last-child').textContent = pc(outTot, o.net) + ' gəlişin';
  const notes = [o.pendN ? `${o.pendN} sifarişin pulu hələ köçməyib (${money(o.pend)} satış): "Pul köçdü" qeyd edəndə hesabata düşəcək.` : null,
    o.over > 0 ? `Birmarket tarifdən ${money(o.over)} artıq tutub — çatdırılmaya daxildir.` : null].filter(Boolean);
  const taxCard = h('div', { class: 'card pd-card rp-tax' },
    h('div', { class: 'pd-h' }, h('span', null, h('span', { class: 'rp-badge tax' }, '%'), 'Vergi'), h('span', { class: 'small muted', style: 'font-weight:500' }, `sadələşdirilmiş · ${String(taxPct()).replace('.', ',')}%`)),
    h('div', { class: 'rp-tax-grid' },
      h('div', null, h('span', null, 'Vergidən əvvəl mənfəət'), h('b', { class: 'num' }, money(pre))),
      h('div', null, h('span', null, 'Ödənilmiş vergi'), h('b', { class: 'num', style: taxPaid ? 'color:var(--bad)' : 'color:var(--muted)' }, money(-taxPaid))),
      h('div', null, h('span', null, 'Xalis mənfəət'), h('b', { class: 'num', style: 'color:' + (res >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(res)))),
    h('div', { class: 'small muted rp-tax-n' }, `Xatırlatma: ümumi satışın ${String(taxPct()).replace('.', ',')}%-i ≈ ${money(taxDue)}. Bu rəqəm hesaba qatılmır. Vergi bankdan tutulanda Xərclərə "Vergi" növü ilə yaz, burada real məbləğ görünəcək.`));
  return h('div', { class: 'pd' },
    h('div', { class: 'pd-top' },
      h('div', { class: 'pd-title' }, h('h1', null, 'Hesabat'), h('div', { class: 'small muted' }, 'Gəliş və çıxış · ' + r.label)),
      h('div', { class: 'pd-tools' }, periodPicker(), h('button', { class: 'btn sm', onclick: openReportSheet, title: 'PDF / Excel yüklə' }, icon('doc'), 'Yüklə'))),
    top,
    h('div', { class: 'rp-grid' }, inCard, outCard),
    taxCard,
    notes.length ? h('div', { class: 'card rp-note small muted' }, notes.join(' ')) : null);
}
function categoryBars(r) {
  const m = new Map();
  for (const s of S.sales) {
    if (!inRange(s.date, r) || VOID.includes(s.status)) continue;
    const c = saleCalc(s); const k = c.product.category || 'Digər';
    m.set(k, round2((m.get(k) || 0) + c.revenue));
  }
  const rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return h('div', { class: 'empty' }, 'Bu dövrdə satış yoxdur.');
  const max = rows[0][1] || 1;
  return h('div', null, rows.map(([k, v]) => h('div', { class: 'hbar' },
    h('div', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, k),
    h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(2, v / max * 100)}%` })),
    h('div', { class: 'num' }, money(v)))));
}

/* ---------- Orders ---------- */
function saleProfitEl(s, c, short) {
  if (VOID.includes(s.status)) return null;
  const v = (c.profit >= 0 ? '+' : '') + money(c.profit);
  return isPaid(s) ? h('span', { class: 'small num', style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, v)
    : h('span', { class: 'small num muted', title: 'Təxmini — pul köçəndən sonra dəqiqləşəcək' }, '≈ ' + v);
}
function saleCard(s) {
  const c = saleCalc(s), pi = payoutInfo(s);
  return h('button', { class: 'pcard prod-card sale-card', onclick: () => openSaleDetail(s) },
    cardPhoto(c.product),
    h('div', { class: 'pcard-body' },
      h('div', { class: 'pcard-title' }, c.product.name || 'Silinmiş məhsul'),
      h('div', { class: 'item-sub num sale-date' }, fmtDate(s.date) + ' · ' + s.qty + ' əd.'),
      h('div', { class: 'pc-foot' },
        h('div', { class: 'pcard-price' }, h('span', { class: 'item-amount num' }, money(c.revenue)), saleProfitEl(s, c)),
        h('div', { class: 'pc-pills' }, isDirect(s) ? h('span', { class: 'pill direct' }, 'Əldən') : null, isDirect(s) && !VOID.includes(s.status) ? null : statusPill(s.status), c.over > 0.1 ? h('span', { class: 'pill bad' }, 'Artıq tutulub') : null, pi ? h('span', { class: 'pill pay ' + pi.cls }, pi.text) : null)))
  );
}
function saleList(list, mode = 'list', opt = {}) {
  if (!list.length) return h('div', { class: 'card empty' }, h('b', null, 'Satış yoxdur'), 'Aşağıdakı + düyməsi ilə ilk satışını qeyd et.');
  if (mode !== 'list') return h('div', { class: 'pcards cols-' + mode }, list.map(saleCard));
  return h('div', { class: 'list' }, list.map((s) => {
    const c = saleCalc(s);
    return h('button', { class: 'item', onclick: () => openSaleDetail(s) },
      productAvatar(c.product),
      h('div', { class: 'item-main' },
        h('div', { class: 'item-title' }, c.product.name || 'Silinmiş məhsul'),
        h('div', { class: 'item-sub num' }, (opt.noDate ? '' : fmtDate(s.date) + ' · ') + s.qty + ' × ' + money(s.unit_price) + (s.note ? ' · ' + s.note : '')),
        h('div', { style: 'margin-top:4px;display:flex;gap:6px;flex-wrap:wrap' }, isDirect(s) ? h('span', { class: 'pill direct' }, 'Əldən') : null, isDirect(s) && !VOID.includes(s.status) ? null : statusPill(s.status), s.order_id && orderLines(s).length > 1 ? h('span', { class: 'pill info' }, orderLines(s).length + ' məhsullu sifariş') : null, c.over > 0.1 ? h('span', { class: 'pill bad' }, 'Artıq tutulub') : null, (() => { const pi = payoutInfo(s); return pi ? h('span', { class: 'pill ' + pi.cls }, pi.text) : null; })())
      ),
      h('div', { class: 'item-right' },
        h('div', { class: 'item-amount num' }, money(c.revenue)),
        VOID.includes(s.status) ? null : isPaid(s)
          ? h('div', { class: 'small num', style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, (c.profit >= 0 ? '+' : '') + money(c.profit))
          : h('div', { class: 'small num muted', title: 'Təxmini — pul köçəndən sonra dəqiqləşəcək' }, '≈ ' + (c.profit >= 0 ? '+' : '') + money(c.profit))
      )
    );
  }));
}
function dayLabel(iso) {
  const t = localISO();
  if (iso === t) return 'Bu gün';
  if (iso === addDays(t, -1)) return 'Dünən';
  const [y, m, d] = iso.split('-');
  return Number(d) + ' ' + MONTHS[Number(m) - 1].toLowerCase() + (y !== t.slice(0, 4) ? ' ' + y : '');
}
function viewOrders() {
  const q = S.orderSearch.trim().toLowerCase();
  let list = S.sales.filter((s) => {
    if (S.orderFilter === 'pending' && !PENDING.includes(s.status)) return false;
    if (S.orderFilter === 'done' && s.status !== 'Çatdırıldı') return false;
    if (S.orderFilter === 'awaiting' && !awaitingPayout(s)) return false;
    if (S.orderFilter === 'void' && !VOID.includes(s.status)) return false;
    if (S.orderFilter === 'direct' && !isDirect(s)) return false;
    if (S.orderMonth !== 'all' && s.date.slice(0, 7) !== S.orderMonth) return false;
    if (q) { const p = productById(s.product_id) || {}; if (!((p.name || '') + ' ' + (p.sku || '') + ' ' + (s.note || '')).toLowerCase().includes(q)) return false; }
    return true;
  });
  const awaitingSort = S.orderFilter === 'awaiting';
  if (awaitingSort) list = list.slice().sort((a, b) => payoutInfo(a).due.localeCompare(payoutInfo(b).due));
  const counts = { all: S.sales.length, pending: S.sales.filter((s) => PENDING.includes(s.status)).length, done: S.sales.filter((s) => s.status === 'Çatdırıldı').length, void: S.sales.filter((s) => VOID.includes(s.status)).length, awaiting: S.sales.filter(awaitingPayout).length, direct: S.sales.filter(isDirect).length };
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Məhsul, SKU və ya qeyd axtar', value: S.orderSearch });
  search.addEventListener('input', () => { S.orderSearch = search.value; const pos = search.selectionStart; render(); const s2 = document.querySelector('.main input[type=search]'); if (s2) { s2.focus(); s2.setSelectionRange(pos, pos); } });
  const total = round2(list.filter((s) => !VOID.includes(s.status)).reduce((t, s) => t + saleCalc(s).revenue, 0));
  // summary of what needs attention, each cell opens its filter
  const sumOf = (arr, f) => round2(arr.reduce((t, s) => t + f(saleCalc(s)), 0));
  const pend = S.sales.filter((s) => PENDING.includes(s.status)), aw = S.sales.filter(awaitingPayout);
  const late = aw.filter((s) => payoutInfo(s).left < 0).length;
  const mr = periodRange('month'); const mon = S.sales.filter((s) => inRange(s.date, mr) && !VOID.includes(s.status));
  const cell = (k, v, sub, f, cls) => h('button', { class: 'ps-cell' + (cls ? ' ' + cls : '') + (S.orderFilter === f ? ' sel' : ''), onclick: () => { S.orderFilter = S.orderFilter === f ? 'all' : f; render(); } }, h('span', null, k), h('b', { class: 'num' }, v), h('em', { class: 'num' }, sub));
  const summary = h('div', { class: 'card prod-sum' },
    cell('Yolda', intf(pend.length), money(sumOf(pend, (c) => c.revenue)), 'pending'),
    cell('Ödəniş gözlənilir', intf(aw.length), '≈ ' + money(sumOf(aw, (c) => c.payout)) + (late ? ` · ${late} gecikir` : ''), 'awaiting', late ? 'bad' : ''),
    h('button', { class: 'ps-cell' + (S.orderMonth === mr.from.slice(0, 7) ? ' sel' : ''), onclick: () => { const ym = mr.from.slice(0, 7); S.orderMonth = S.orderMonth === ym ? 'all' : ym; render(); } },
      h('span', null, 'Bu ay · ' + MONTHS[Number(mr.from.slice(5, 7)) - 1]), h('b', { class: 'num' }, intf(mon.length)), h('em', { class: 'num' }, money(sumOf(mon, (c) => c.revenue)))),
    cell('İmtina / qaytarma', intf(counts.void), counts.all ? pct(counts.void / counts.all) + ' sifarişdən' : '—', 'void'));
  let body;
  if (!list.length) body = saleList(list, S.orderView);
  else if (S.orderView !== 'list' || awaitingSort) body = saleList(list, S.orderView);
  else {
    const groups = [...list.reduce((m, s) => { if (!m.has(s.date)) m.set(s.date, []); m.get(s.date).push(s); return m; }, new Map())];
    body = h('div', null, groups.map(([d, ss]) => h('div', { class: 'exp-group' },
      h('div', { class: 'exp-gh' }, h('span', null, dayLabel(d)), h('span', { class: 'num' }, ss.length + ' sifariş · ' + money(round2(ss.filter((s) => !VOID.includes(s.status)).reduce((t, s) => t + saleCalc(s).revenue, 0))))),
      saleList(ss, 'list', { noDate: true }))));
  }
  return h('div', null,
    topbar('Sifarişlər', viewToggle('orderView')),
    summary,
    h('div', { class: 'search', style: 'margin-top:12px' }, icon('search'), search),
    h('div', { class: 'chips' },
      [['all', 'Hamısı'], ['pending', 'Yolda'], ['awaiting', 'Ödəniş gözlənilir'], ['done', 'Təslim edilib'], ['direct', 'Əldən'], ['void', 'İmtina / qaytarma']].map(([id, l]) =>
        (id === 'direct' && !counts.direct) ? null : h('button', { class: 'chip' + (S.orderFilter === id ? ' active' : ''), onclick: () => { S.orderFilter = id; render(); } }, l + ' · ' + counts[id]))),
    h('div', { class: 'list-head' },
      h('span', { class: 'small muted' }, intf(list.length) + ' sifariş · ' + money(total)),
      select([['all', 'Bütün aylar'], ...monthOptions()], S.orderMonth, { class: 'sort-select', 'aria-label': 'Ay', onchange: (e) => { S.orderMonth = e.target.value; render(); } })),
    body);
}
// Ask how much Birmarket really transferred; store it as the actual deduction (revenue − payout).
function payoutInput(s, c) {
  const cur = s.actual_deduction != null ? round2(c.revenue - s.actual_deduction) : null;
  return h('input', { class: 'input', inputmode: 'decimal', placeholder: 'Təxmini: ' + money(round2(c.revenue - c.est)), value: cur != null ? String(cur).replace('.', ',') : '' });
}
function readPayout(input, c) {
  const raw = input.value.trim();
  if (raw === '') return { ok: true, ded: null };
  const v = num(raw);
  if (v == null || v < 0) return { ok: false };
  if (v > c.revenue) return { ok: false, msg: 'Hesaba köçən pul satış məbləğindən çox ola bilməz' };
  return { ok: true, ded: round2(c.revenue - v) };
}
// mode 'deliver': order just delivered — money usually not here yet. mode 'paid': money arrived, enter the amount.
// For an order with several products, Birmarket sends one transfer: the amount is split over the lines by revenue.
function openPayoutPrompt(s, mode = 'deliver') {
  const lines = orderLines(s).filter((x) => x === s || !VOID.includes(x.status));
  const multi = lines.length > 1;
  const calcs = lines.map(saleCalc);
  const revenue = round2(calcs.reduce((t, c) => t + c.revenue, 0));
  const est = round2(calcs.reduce((t, c) => t + c.est, 0));
  const curPaid = lines.every((x) => x.actual_deduction != null) ? round2(revenue - lines.reduce((t, x) => t + Number(x.actual_deduction), 0)) : null;
  const input = h('input', { class: 'input', inputmode: 'decimal', placeholder: 'Təxmini: ' + money(round2(revenue - est)), value: curPaid != null ? String(curPaid).replace('.', ',') : '' });
  const dateIn = h('input', { class: 'input', type: 'date', value: s.payout_date || localISO() });
  let close;
  const save = async (patchFor, msg) => {
    await run(async () => {
      for (let i = 0; i < lines.length; i++) {
        const patch = patchFor(lines[i], i);
        const { error } = await sb.from('sales').update(patch).eq('id', lines[i].id); if (error) throw error;
        Object.assign(lines[i], patch);
      }
    }, msg);
    close(); render();
  };
  const delivered = (x) => ({ status: 'Çatdırıldı', delivered_date: x.delivered_date || s.delivered_date || localISO() });
  const due = addBusinessDays(s.delivered_date || localISO(), payoutDays());
  const paidBtn = h('button', { class: 'btn primary block', style: 'margin-bottom:10px', onclick: () => {
    const raw = input.value.trim(); const v = num(raw);
    if (raw === '' || v == null || v < 0) return toast('Məbləği yaz');
    if (v > revenue) return toast('Hesaba köçən pul satış məbləğindən çox ola bilməz');
    const dedTotal = round2(revenue - v); let left = dedTotal;
    const deds = calcs.map((c, i) => { if (i === calcs.length - 1) return round2(left); const d = round2(revenue ? dedTotal * c.revenue / revenue : 0); left -= d; return d; });
    save((x, i) => ({ ...delivered(x), actual_deduction: deds[i], payout_date: dateIn.value || localISO() }), 'Ödəniş qeyd edildi ✓');
  } }, 'Pul köçdü — yadda saxla');
  close = openSheet(mode === 'deliver' ? 'Sifariş təslim edildi' : 'Hesaba nə qədər köçdü?', h('div', null,
    multi ? h('div', { class: 'order-box' }, h('div', { class: 'small muted', style: 'font-weight:600;margin-bottom:6px' }, `Bu sifarişdə ${lines.length} məhsul var — pul bir dəfə, birlikdə köçür:`),
      lines.map((x, i) => h('div', { class: 'kv' }, h('span', null, calcs[i].product.name || ''), h('span', { class: 'num' }, money(calcs[i].revenue)))),
      h('div', { class: 'kv', style: 'font-weight:700' }, h('span', null, 'Cəmi'), h('span', { class: 'num' }, money(revenue))))
      : h('div', { class: 'selected-product' }, productAvatar(calcs[0].product), h('div', { style: 'min-width:0' }, h('div', { class: 'item-title' }, calcs[0].product.name || ''), h('div', { class: 'small muted num' }, `Satış: ${money(revenue)}`))),
    mode === 'deliver' ? [
      h('div', { class: 'note info' }, `Birmarket pulu ${payoutDays()} iş günü ərzində köçürür: ən gec ${fmtDate(due)}.`),
      h('button', { class: 'btn primary block', style: 'margin-bottom:18px', onclick: () => save((x) => delivered(x), 'Təslim edildi ✓ Ödəniş gözlənilir') }, 'Pul hələ köçməyib — gözləyirəm'),
      h('div', { class: 'small muted', style: 'margin-bottom:10px;font-weight:600' }, 'Pul artıq köçübsə:')
    ] : null,
    h('div', { class: 'row2' }, field(multi ? 'Bütün sifariş üçün köçən pul (AZN)' : 'Hesaba köçən pul (AZN)', input), field('Köçürmə tarixi', dateIn)),
    h('div', { class: 'small muted', style: 'margin:-6px 0 12px' }, `Tətbiqin təxmini hesabı: ${money(round2(revenue - est))}`),
    paidBtn
  ));
}
function openSaleDetail(s) {
  if (isDirect(s)) return openDirectDetail(s);
  const c = saleCalc(s);
  const p = c.product;
  const actual = s.actual_deduction != null;
  // cancelled or returned with nothing booked: no money is coming, so no payout or profit to show
  const off = VOID.includes(s.status) && !actual;
  const input = payoutInput(s, c);
  const group = orderLines(s), multi = group.length > 1;
  const onlyThis = h('input', { type: 'checkbox', id: 'onlythis' });
  let close;
  const setStatus = async (st) => {
    const targets = multi && !onlyThis.checked ? group : [s];
    if (st === 'Çatdırıldı' && s.status !== 'Çatdırıldı' && targets.length === group.length) { close(); openPayoutPrompt(s, 'deliver'); return; }
    await run(async () => {
      for (const x of targets) {
        const patch = { status: st, delivered_date: st === 'Çatdırıldı' ? (x.delivered_date || localISO()) : x.delivered_date, payout_date: st === 'Çatdırıldı' ? x.payout_date : null };
        const { error } = await sb.from('sales').update(patch).eq('id', x.id); if (error) throw error; Object.assign(x, patch);
      }
    }, 'Status: ' + stLabel(st) + (targets.length > 1 ? ` (${targets.length} məhsul)` : ''));
    close(); render();
  };
  const addToOrder = async () => {
    try {
      if (!s.order_id) await run(async () => { const oid = crypto.randomUUID(); const { error } = await sb.from('sales').update({ order_id: oid }).eq('id', s.id); if (error) throw error; s.order_id = oid; });
      close(); openSaleSheet(null, s);
    } catch {}
  };
  const pi = payoutInfo(s);
  close = openSheet('Sifariş', h('div', null,
    h('div', { class: 'selected-product' }, productAvatar(p), h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:700' }, p.name || 'Silinmiş məhsul'), h('div', { class: 'small muted' }, (p.sku || '') + ' · ' + fmtDate(s.date)))),
    multi ? h('div', { class: 'order-box' }, h('div', { class: 'small muted', style: 'font-weight:600;margin-bottom:6px' }, `Bu sifarişdə ${group.length} məhsul var`),
      group.map((x) => { const xc = saleCalc(x); return h('button', { class: 'kv order-line' + (x === s ? ' current' : ''), onclick: () => { if (x !== s) { close(); openSaleDetail(x); } } },
        h('span', null, (xc.product.name || '') + (x.qty > 1 ? ' × ' + x.qty : '')), h('span', { class: 'num' }, money(xc.revenue) + (VOID.includes(x.status) ? ' · ' + x.status : ''))); }),
      c.od ? h('div', { class: 'small muted', style: 'margin-top:6px' }, `Logistika bütün sifariş (${money(c.od.total)}, ${c.od.pkg}) üçün bir dəfə hesablanır.`) : null) : null,
    h('div', { class: 'field' }, h('label', null, 'Status'), h('div', { class: 'status-grid' }, STATUSES.map((st) => h('button', { class: 'chip' + (s.status === st ? ' active' : ''), onclick: () => setStatus(st) }, stLabel(st)))),
      multi ? h('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center;margin-top:8px' }, onlyThis, 'Statusu yalnız bu məhsula tətbiq et (məs. bir məhsul qaytarılıb)') : null),
    off ? h('div', { class: 'note warn' }, `${s.status === 'İmtina' ? 'Alıcı imtina edib' : s.status === 'Mal qayıdır' ? 'Mal geri qayıdır' : 'Mal qayıdıb'}. Satışa və qazanca daxil deyil.` + (onOrder(p) ? '' : isAway(s) ? ' Mal anbarda sayılmır, əlinə çatanda "Qaytarıldı" seç.' : ' Mal anbardadır.')) : null,
    h('div', { class: 'breakdown num' },
      h('div', { class: 'line' }, h('span', null, `Satış (${s.qty} × ${money(s.unit_price)})`), h('span', null, money(c.revenue))),
      off ? null : h('div', { class: 'line' }, h('span', null, 'Hesaba köçən' + (actual ? ' (faktiki)' : ' (təxmini)')), h('span', null, money(c.payout))),
      off ? null : h('div', { class: 'line' }, h('span', { class: 'muted' }, 'Birmarket tutulması'), h('span', { class: 'muted' }, money(c.ded))),
      h('div', { class: 'line' }, h('span', null, 'Alış dəyəri' + (s.buy_wallet ? ' · ' + (s.buy_wallet === 'cash' ? 'nağddan' : 'bankdan') + ' verilib' : '')), h('span', null, (off ? '' : '−') + money(c.cost))),
      off ? null : h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc' + (isPaid(s) ? '' : ' (təxmini)')), h('span', { style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(c.profit)))
    ),
    c.over > 0.1 ? h('div', { class: 'note bad' }, `Birmarket tarifdən ${money(c.over)} artıq tutub (tarifə görə hesaba ${money(round2(c.revenue - c.est))} köçməli idi). Kabinetdə yoxla.`) : null,
    pi ? h('div', { class: 'card', style: 'box-shadow:none;background:var(--bg);margin-bottom:14px' },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px' }, h('div', null, h('div', { style: 'font-weight:700' }, pi.text), h('div', { class: 'small muted' }, `Təslim edilib: ${fmtDate(s.delivered_date || s.date)} · ən gec: ${fmtDate(pi.due)}`)), h('span', { class: 'pill ' + pi.cls }, pi.left < 0 ? 'Gecikir' : 'Gözlənilir')),
      h('button', { class: 'btn primary block', onclick: () => { close(); openPayoutPrompt(s, 'paid'); } }, 'Pul köçdü')) : null,
    s.payout_date ? h('div', { class: 'note info' }, `Pul köçürülüb: ${fmtDate(s.payout_date)}`) : null,
    s.note ? h('div', { class: 'note info' }, s.note) : null,
    multi ? (s.status === 'Çatdırıldı' ? h('button', { class: 'btn block', style: 'margin-bottom:10px', onclick: () => { close(); openPayoutPrompt(s, 'paid'); } }, 'Sifariş üzrə köçən pulu yaz / düzəlt') : null) : off ? null : field('Hesaba köçən pul (faktiki, AZN)', input, 'Kabinetdəki rəqəmi yaz. Boş qalsa, təxmini hesablanır.'),
    multi || off ? null : h('div', { class: 'btn-row', style: 'margin-bottom:10px' },
      h('button', { class: 'btn primary', onclick: async () => {
        const r = readPayout(input, c);
        if (!r.ok) return toast(r.msg || 'Rəqəm düzgün deyil');
        const patch = { actual_deduction: r.ded };
        if (s.status === 'Çatdırıldı') patch.payout_date = r.ded == null ? null : (s.payout_date || localISO());
        await run(async () => { const { error } = await sb.from('sales').update(patch).eq('id', s.id); if (error) throw error; Object.assign(s, patch); }, 'Yadda saxlandı');
        close(); render();
      } }, 'Yadda saxla')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => { close(); openSaleSheet(s); } }, 'Redaktə et'),
      h('button', { class: 'btn', onclick: addToOrder }, '+ Sifarişə məhsul'),
      h('button', { class: 'btn danger', onclick: () => { close(); confirmSheet('Sifarişi sil?', 'Bu sifariş həmişəlik silinəcək.', 'Sil', async () => {
        await run(async () => { const { error } = await sb.from('sales').delete().eq('id', s.id); if (error) throw error; S.sales = S.sales.filter((x) => x.id !== s.id); }, 'Silindi'); render();
      }); } }, 'Sil'))
  ));
}

function openDirectDetail(s) {
  const c = saleCalc(s), p = c.product, back = VOID.includes(s.status);
  let close;
  const setStatus = async (st) => {
    const patch = { status: st, payout_date: st === 'Çatdırıldı' ? s.date : null, delivered_date: st === 'Çatdırıldı' ? s.date : s.delivered_date };
    await run(async () => { const { error } = await sb.from('sales').update(patch).eq('id', s.id); if (error) throw error; Object.assign(s, patch); }, st === 'Çatdırıldı' ? 'Satış bərpa edildi' : 'Qaytarıldı kimi qeyd edildi');
    close(); render();
  };
  close = openSheet('Əldən satış', h('div', null,
    h('div', { class: 'selected-product' }, productAvatar(p), h('div', { style: 'min-width:0' }, h('div', { style: 'font-weight:700' }, p.name || 'Silinmiş məhsul'), h('div', { class: 'small muted' }, (p.sku || '') + ' · ' + fmtDate(s.date) + ' · ' + (s.payment_method || 'Nağd')))),
    back ? h('div', { class: 'note warn' }, 'Bu satış qaytarılıb: mənfəətə düşmür, mal stoka qayıdıb.') : null,
    h('div', { class: 'breakdown num' },
      h('div', { class: 'line' }, h('span', null, `Satış (${s.qty} × ${money(s.unit_price)})`), h('span', null, money(c.revenue))),
      h('div', { class: 'line' }, h('span', { class: 'muted' }, 'Birmarket tutulması'), h('span', { class: 'muted' }, 'yoxdur')),
      h('div', { class: 'line' }, h('span', null, 'Alış dəyəri'), h('span', null, '−' + money(c.cost))),
      h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc'), h('span', { style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(c.profit)))),
    s.note ? h('div', { class: 'note info' }, s.note) : null,
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => { close(); openSaleSheet(s); } }, 'Redaktə et'),
      h('button', { class: 'btn', onclick: () => setStatus(back ? 'Çatdırıldı' : 'Qaytarıldı') }, back ? 'Satışı bərpa et' : 'Qaytarıldı'),
      h('button', { class: 'btn danger', onclick: () => { close(); confirmSheet('Satışı sil?', 'Bu satış həmişəlik silinəcək.', 'Sil', async () => {
        await run(async () => { const { error } = await sb.from('sales').delete().eq('id', s.id); if (error) throw error; S.sales = S.sales.filter((x) => x.id !== s.id); }, 'Silindi'); render();
      }); } }, 'Sil'))));
}

/* ---------- Sale form ---------- */
function openSaleSheet(existing, orderFrom) {
  const products = S.products.filter((p) => !p.archived || (existing && p.id === existing.product_id));
  if (!products.length) { toast('Əvvəlcə məhsul əlavə et'); go('products'); return; }
  const st = {
    product: existing ? productById(existing.product_id) : null,
    qty: existing ? existing.qty : 1,
    price: existing ? existing.unit_price : null,
    method: existing ? existing.payment_method : 'Bank kartı',
    status: existing ? existing.status : 'Kuryerdə',
    date: existing ? existing.date : localISO(),
    note: existing ? existing.note || '' : '',
    q: '',
    orderId: existing ? existing.order_id : orderFrom ? orderFrom.order_id : null,
    channel: existing ? (existing.channel || 'birmarket') : orderFrom ? 'birmarket' : (S.lastChannel || 'birmarket'),
    buyCost: existing && existing.unit_cost != null ? existing.unit_cost : null,
    buyWallet: existing ? existing.buy_wallet || null : null
  };
  if (orderFrom) { st.method = orderFrom.payment_method; st.status = orderFrom.status; st.date = orderFrom.date; st.note = orderFrom.note || ''; }
  const orderSaved = () => st.orderId ? S.sales.filter((x) => x.order_id === st.orderId && (!existing || x.id !== existing.id)) : [];
  const orderBanner = () => { const ls = orderSaved(); return ls.length ? h('div', { class: 'order-box' }, h('div', { class: 'small muted', style: 'font-weight:600;margin-bottom:6px' }, `Bu sifarişdə artıq ${ls.length} məhsul var — bu məhsul da ona əlavə olunur:`),
    ls.map((x) => h('div', { class: 'kv' }, h('span', null, (productById(x.product_id) || {}).name || ''), h('span', { class: 'num' }, money(lineRev(x)))))) : null; };
  const body = h('div');
  let close;
  const draw = () => {
    if (!st.product) {
      const search = h('input', { class: 'input', type: 'search', placeholder: 'Məhsul axtar…', value: st.q });
      const listEl = h('div', { class: 'pick-list' });
      const fill = () => {
        const q = st.q.trim().toLowerCase();
        const items = products.filter((p) => !q || (p.name + ' ' + p.sku + ' ' + p.category).toLowerCase().includes(q))
          .sort((a, b) => (onOrder(b) || stockOf(b) > 0) - (onOrder(a) || stockOf(a) > 0) || a.name.localeCompare(b.name));
        listEl.replaceChildren(...(items.length ? items.map((p) => {
          const stock = stockOf(p);
          return h('button', { class: 'pick', onclick: () => { st.product = p; st.price = p.sale_price; st.buyCost = p.purchase_price; draw(); } },
            productAvatar(p),
            h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, p.name), h('div', { class: 'item-sub' }, p.sku + ' · ' + p.category)),
            h('div', { class: 'item-right' }, h('div', { class: 'item-amount num' }, money(p.sale_price)), onOrder(p) ? h('span', { class: 'pill info' }, 'Sifarişlə') : h('span', { class: 'pill ' + (stock > 0 ? 'ok' : 'bad') }, stock > 0 ? 'Stok: ' + stock : 'Bitib')));
        }) : [h('div', { class: 'empty' }, 'Tapılmadı')]));
      };
      search.addEventListener('input', () => { st.q = search.value; fill(); });
      fill();
      body.replaceChildren(...[orderBanner(), h('div', { class: 'search' }, icon('search'), search), listEl].filter(Boolean));
      return;
    }
    const p = st.product;
    const stock = stockOf(p) + (existing && existing.product_id === p.id && (!VOID.includes(existing.status) || isAway(existing)) ? existing.qty : 0);
    const qtyInput = h('input', { type: 'number', inputmode: 'numeric', min: '1', value: st.qty, 'aria-label': 'Say' });
    const priceInput = h('input', { class: 'input', inputmode: 'decimal', value: String(st.price ?? '').replace('.', ',') });
    const preview = h('div');
    const warn = h('div');
    // made-to-order: what this unit cost at the wholesaler (taxi included) and which pocket paid
    if (st.buyCost == null) st.buyCost = p.purchase_price;
    if (onOrder(p) && !existing && !st.buyWallet) st.buyWallet = localStorage.getItem('lastWallet') || 'cash';
    const buyInput = h('input', { class: 'input', inputmode: 'decimal', value: String(st.buyCost ?? '').replace('.', ',') });
    buyInput.addEventListener('input', () => { st.buyCost = num(buyInput.value) ?? 0; update(); });
    const buyWalletSel = select([['cash', 'Nağddan'], ['bank', 'Bank hesabından'], ['', 'Kassaya yazma']], st.buyWallet || '', { onchange: (e) => { st.buyWallet = e.target.value || null; if (st.buyWallet) localStorage.setItem('lastWallet', st.buyWallet); } });
    const buyBox = onOrder(p) ? h('div', { class: 'order-box' },
      h('div', { class: 'small muted', style: 'font-weight:600;margin-bottom:8px' }, 'Bu məhsulu sifariş gələndə topdandan alırsan'),
      h('div', { class: 'row2' }, field('Alış qiyməti, 1 ədəd', buyInput, 'Taksi/yol daxil'), field('Pulu verdim', buyWalletSel))) : null;
    const update = () => {
      const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
      const price = num(priceInput.value) ?? 0;
      st.qty = qty; st.price = price;
      const direct = st.channel === 'direct';
      const c = saleCalc({ channel: st.channel, id: existing?.id || '__new', unit_cost: onOrder(p) ? (num(buyInput.value) ?? 0) : existing && existing.product_id === p.id ? existing.unit_cost : null, product_id: p.id, qty, unit_price: price, payment_method: st.method, status: st.status, order_id: st.orderId, actual_deduction: existing?.actual_deduction ?? null });
      if (direct) {
        preview.replaceChildren(h('div', { class: 'breakdown num' },
          h('div', { class: 'line' }, h('span', null, 'Satış (pul əlinə keçir)'), h('span', null, money(c.revenue))),
          h('div', { class: 'line' }, h('span', { class: 'muted' }, 'Birmarket tutulması'), h('span', { class: 'muted' }, 'yoxdur')),
          h('div', { class: 'line' }, h('span', null, 'Alış dəyəri'), h('span', null, '−' + money(c.cost))),
          h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc'), h('span', { style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(c.profit)))));
      } else preview.replaceChildren(h('div', { class: 'breakdown num' },
        h('div', { class: 'line' }, h('span', null, 'Satış'), h('span', null, money(c.revenue))),
        h('div', { class: 'line' }, h('span', null, existing?.actual_deduction != null ? 'Birmarket tutulması (faktiki)' : 'Birmarket tutulması (təxmini)'), h('span', null, '−' + money(c.ded))),
        existing?.actual_deduction != null ? null : dedLines(c.revenue, p.commission_pct, st.method, p.package_type || 'Paket', c.od),
        h('div', { class: 'line' }, h('span', null, 'Hesaba köçəcək'), h('span', null, money(c.payout))),
        h('div', { class: 'line' }, h('span', null, 'Alış dəyəri'), h('span', null, '−' + money(c.cost))),
        h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc'), h('span', { style: 'color:' + (c.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(c.profit)))));
      const needs = !VOID.includes(st.status);
      warn.replaceChildren(needs && !onOrder(p) && qty > stock ? h('div', { class: 'note warn' }, stock <= 0 ? 'Bu məhsulun stoku bitib. Yenə də yadda saxlaya bilərsən, amma əvvəlcə stok əlavə etməyin məsləhətdir.' : `Stokda yalnız ${stock} ədəd var.`) : '');
    };
    qtyInput.addEventListener('input', update); priceInput.addEventListener('input', update);
    const stepper = h('div', { class: 'stepper' },
      h('button', { type: 'button', 'aria-label': 'Azalt', onclick: () => { qtyInput.value = Math.max(1, (parseInt(qtyInput.value, 10) || 1) - 1); update(); } }, '−'),
      qtyInput,
      h('button', { type: 'button', 'aria-label': 'Artır', onclick: () => { qtyInput.value = (parseInt(qtyInput.value, 10) || 0) + 1; update(); } }, '+'));
    const direct = st.channel === 'direct';
    if (direct && !DIRECT_METHODS.includes(st.method)) st.method = 'Nağd';
    if (!direct && !(st.method in fees())) st.method = 'Bank kartı';
    const methodSel = direct ? select(DIRECT_METHODS, st.method, { onchange: (e) => { st.method = e.target.value; } })
      : select(Object.keys(fees()).map((m) => [m, `${m} (${String(fees()[m]).replace('.', ',')}%)`]), st.method, { onchange: (e) => { st.method = e.target.value; update(); } });
    const chanSeg = (existing || st.orderId) ? null : h('div', { class: 'seg seg-wide', style: 'margin-bottom:12px' },
      [['birmarket', 'Birmarket-də'], ['direct', 'Əldən satış']].map(([id, l]) => h('button', { class: st.channel === id ? 'active' : '', onclick: () => { st.channel = id; S.lastChannel = id; draw(); } }, l)));
    const statusSel = select(STATUSES.map((x) => [x, stLabel(x)]), st.status, { onchange: (e) => { st.status = e.target.value; update(); } });
    const dateInput = h('input', { class: 'input', type: 'date', value: st.date, onchange: (e) => { st.date = e.target.value; } });
    const noteInput = h('input', { class: 'input', placeholder: 'Sifariş № və ya qeyd', value: st.note, oninput: (e) => { st.note = e.target.value; } });
    const doSave = async (another) => {
      update();
      if (!(st.price > 0)) { toast('Qiyməti yaz'); return; }
      saveBtn.disabled = true; moreBtn && (moreBtn.disabled = true);
      if (another && !st.orderId) st.orderId = crypto.randomUUID();
      const row = { order_id: st.orderId || null, unit_cost: onOrder(p) ? round2(st.buyCost || 0) : existing && existing.product_id === p.id && existing.unit_cost != null ? existing.unit_cost : (Number(p.purchase_price) || 0), buy_wallet: onOrder(p) ? st.buyWallet || null : existing ? existing.buy_wallet ?? null : null, product_id: p.id, qty: st.qty, unit_price: round2(st.price), payment_method: st.method, status: st.status, date: st.date || localISO(), note: st.note.trim() || null,
        delivered_date: st.status === 'Çatdırıldı' ? (existing?.delivered_date || localISO()) : (existing?.delivered_date ?? null),
        payout_date: st.status === 'Çatdırıldı' ? (existing?.payout_date ?? null) : null, channel: st.channel };
      if (st.channel === 'direct') {
        const back = existing && isDirect(existing) && VOID.includes(existing.status);
        Object.assign(row, { order_id: null, actual_deduction: 0, status: back ? existing.status : 'Çatdırıldı', delivered_date: row.date, payout_date: back ? null : row.date });
      }
      try {
        let saved;
        await run(async () => {
          if (existing) {
            const { data, error } = await sb.from('sales').update(row).eq('id', existing.id).select().single(); if (error) throw error;
            Object.assign(existing, normSale(data)); saved = existing;
          } else {
            const { data, error } = await sb.from('sales').insert(row).select().single(); if (error) throw error;
            saved = normSale(data); S.sales.unshift(saved);
            S.sales.sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
          }
        }, existing ? 'Yadda saxlandı' : another ? 'Əlavə edildi — növbəti məhsulu seç' : 'Satış qeyd edildi ✓');
        render();
        if (another) { st.product = null; st.qty = 1; st.price = null; st.q = ''; draw(); return; }
        close();
        if (saved.status === 'Çatdırıldı' && !saved.payout_date) openPayoutPrompt(saved, 'deliver');
      } catch { saveBtn.disabled = false; moreBtn && (moreBtn.disabled = false); }
    };
    const saveBtn = h('button', { class: 'btn primary block', onclick: () => doSave(false) }, existing ? 'Yadda saxla' : st.channel === 'direct' ? 'Əldən satışı qeyd et' : (orderSaved().length ? 'Sifarişi tamamla' : 'Satışı qeyd et'));
    const moreBtn = existing || st.channel === 'direct' ? null : h('button', { class: 'btn block', style: 'margin-top:10px', onclick: () => doSave(true) }, icon('plus'), 'Bu sifarişə daha bir məhsul');
    body.replaceChildren(...[
      orderBanner(),
      h('div', { class: 'selected-product' },
        productAvatar(p),
        h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'item-title' }, p.name), h('div', { class: 'small muted' }, onOrder(p) ? `${p.sku} · sifarişlə` : `${p.sku} · stok: ${stock}`)),
        !existing ? h('button', { class: 'btn sm', onclick: () => { st.product = null; draw(); } }, 'Dəyiş') : null),
      chanSeg,
      h('div', { class: 'row2' }, field('Say', stepper), field('Qiymət (AZN)', priceInput)),
      warn, buyBox,
      st.channel === 'direct' ? field('Ödəniş', methodSel) : h('div', { class: 'row2' }, field('Ödəniş', methodSel), field('Status', statusSel)),
      field('Tarix', dateInput),
      field('Qeyd', noteInput),
      preview, saveBtn, moreBtn
    ].filter(Boolean));
    update();
  };
  draw();
  close = openSheet(existing ? 'Satışı redaktə et' : 'Yeni satış', body);
}

/* ---------- Products ---------- */
const taxPct = () => Number(S.settings?.tax_pct ?? 2);
const lowMargin = () => (S.settings?.low_margin ?? 15) / 100;
const marginTone = (m) => m == null ? 'muted' : m < 0 ? 'bad' : m < lowMargin() ? 'warn' : 'ok';
function stockPill(p) {
  const ss = stockStatus(p), stock = stockOf(p);
  return h('span', { class: 'pill ' + ss.cls }, ss.label === 'Normal' ? 'Stok: ' + stock : ss.label === 'Sifarişlə' ? 'Sifarişlə' : ss.label + (ss.label === 'Azalır' ? ': ' + stock : ''));
}
function productItem(p) {
  const ue = unitEconomics(p), sold = soldQty(p.id);
  return h('button', { class: 'item prod-item', onclick: () => openProductDetail(p) },
    productAvatar(p),
    h('div', { class: 'item-main' },
      h('div', { class: 'item-title' }, p.name),
      h('div', { class: 'item-sub' }, p.sku + ' · ' + p.category + (sold ? ' · ' + sold + ' satılıb' : '')),
      h('div', { style: 'margin-top:5px;display:flex;gap:6px;flex-wrap:wrap' }, stockPill(p), p.archived ? h('span', { class: 'pill info' }, 'Arxivdə') : null)),
    h('div', { class: 'item-right' },
      h('div', { class: 'item-amount num' }, money(p.sale_price)),
      h('div', { class: 'small num', style: 'color:' + (ue.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, (ue.profit >= 0 ? '+' : '') + money(ue.profit) + ' / əd.'),
      h('span', { class: 'pill pm-pill ' + marginTone(ue.margin), style: 'margin-top:4px' }, pct(ue.margin))));
}
function cardPhoto(p) {
  const url = thumbUrl(p), ini = initials(p && p.name);
  const ph = h('div', { class: 'pcard-photo' + (url ? '' : ' noimg') }, url ? null : ini);
  if (url) { const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' }); img.addEventListener('error', () => { img.remove(); ph.classList.add('noimg'); ph.textContent = ini; }); ph.append(img); }
  return ph;
}
function productCard(p) {
  const ue = unitEconomics(p), sold = soldQty(p.id);
  const photo = cardPhoto(p);
  return h('button', { class: 'pcard prod-card', onclick: () => openProductDetail(p) },
    photo,
    h('div', { class: 'pcard-body' },
      h('div', { class: 'pcard-title' }, p.name),
      h('div', { class: 'item-sub' }, p.sku + ' · ' + p.category),
      h('div', { class: 'pc-foot' },
        h('div', { class: 'pcard-price' },
          h('span', { class: 'item-amount num' }, money(p.sale_price)),
          h('span', { class: 'small num', style: 'color:' + (ue.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, (ue.profit >= 0 ? '+' : '') + money(ue.profit))),
        h('div', { class: 'pc-pills' }, stockPill(p), h('span', { class: 'pill ' + marginTone(ue.margin) }, pct(ue.margin)), sold ? h('span', { class: 'pill info pc-sold' }, sold + ' satılıb') : null, p.archived ? h('span', { class: 'pill info' }, 'Arxivdə') : null))));
}
function viewToggle(key = 'productView') {
  const opts = [['list', 'vlist', 'Siyahı'], ['2', 'vgrid4', 'Sırada 2'], ['3', 'vgrid6', 'Sırada 3']];
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Görünüş' }, opts.map(([id, ic, label]) =>
    h('button', { class: S[key] === id ? 'active' : '', 'aria-pressed': String(S[key] === id), 'aria-label': label, title: label,
      onclick: () => { S[key] = id; localStorage.setItem(key, id); render(); } }, icon(ic))));
}
const PRODUCT_SORTS = [['stock', 'Stoka görə'], ['profit', 'Qazanca görə'], ['margin', 'Marjaya görə'], ['sold', 'Ən çox satılan'], ['name', 'Ada görə'], ['sku', 'SKU']];
function viewProducts() {
  const q = S.productSearch.trim().toLowerCase();
  // sold-out shelf products live in Anbar → Bitənlər; a search still finds them here
  const isOut = (p) => stockStatus(p).label === 'Bitib';
  const visible = S.products.filter((p) => S.showArchived ? true : !p.archived);
  const active = S.products.filter((p) => !p.archived);
  const cats = [...new Set(visible.map((p) => p.category))].sort();
  if (S.productCat === 'out') S.productCat = 'all';
  const sortBy = S.productSort || 'stock';
  const rank = (x) => ({ Bitib: 0, Azalır: 1, Normal: 2, 'Sifarişlə': 3 }[stockStatus(x).label]);
  const cmp = {
    stock: (a, b) => rank(a) - rank(b) || a.sku.localeCompare(b.sku),
    profit: (a, b) => unitEconomics(b).profit - unitEconomics(a).profit,
    margin: (a, b) => (unitEconomics(b).margin ?? -9) - (unitEconomics(a).margin ?? -9),
    sold: (a, b) => soldQty(b.id) - soldQty(a.id) || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name, 'az'),
    sku: (a, b) => a.sku.localeCompare(b.sku)
  }[sortBy];
  const list = visible.filter((p) => (q || !isOut(p)) && (S.productCat === 'all' || p.category === S.productCat) && (!q || (p.name + ' ' + p.sku).toLowerCase().includes(q))).sort(cmp);
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Məhsul və ya SKU axtar', value: S.productSearch });
  search.addEventListener('input', () => { S.productSearch = search.value; const pos = search.selectionStart; render(); const s2 = document.querySelector('.main input[type=search]'); if (s2) { s2.focus(); s2.setSelectionRange(pos, pos); } });
  const stat = (k, v, sub, onclick, cls) => h(onclick ? 'button' : 'div', { class: 'ps-cell' + (cls ? ' ' + cls : ''), onclick: onclick || null }, h('span', null, k), h('b', { class: 'num' }, v), sub ? h('em', { class: 'num' }, sub) : null);
  const inv = invTotals(active);
  const catCount = (c) => visible.filter((p) => p.category === c && (q || !isOut(p))).length;
  return h('div', null,
    topbar('Məhsullar', viewToggle('productView')),
    (() => {
      const outN = active.filter((p) => !onOrder(p) && stockOf(p) <= 0).length;
      const cell = (ic, cls, label, value, sub, onclick) => h('button', { class: 'pm-cell', onclick },
        h('span', { class: 'pd-ic ' + cls }, icon(ic)),
        h('div', null, h('span', { class: 'pm-l' }, label), h('b', { class: 'num' }, value), h('span', { class: 'pm-s' }, sub)));
      return h('div', { class: 'card prod-mini2' },
        cell('box', 'teal', 'Ümumi məhsul', intf(active.length), `${new Set(active.map((p) => p.category)).size} kateqoriya` + (outN ? ` · ${outN} bitib` : ''), () => go('stock')),
        cell('stock', 'blue', 'Anbarda', intf(inv.st.n), `məhsul · ${intf(inv.st.units)} əd.`, () => { S.stockTab = 'shelf'; go('stock'); }),
        cell('orders', 'violet', 'Sifarişlə', intf(inv.od.n), 'məhsul · topdandan', () => { S.stockTab = 'order'; go('stock'); }));
    })(),
    h('div', { class: 'search', style: 'margin-top:12px' }, icon('search'), search),
    h('button', { class: 'btn primary block add-wide', onclick: () => openProductForm() }, icon('plus'), 'Yeni məhsul əlavə et'),
    h('div', { class: 'chips' },
      h('button', { class: 'chip' + (S.productCat === 'all' ? ' active' : ''), onclick: () => { S.productCat = 'all'; render(); } }, 'Hamısı'),
      cats.filter((c) => catCount(c) || S.productCat === c).map((c) => h('button', { class: 'chip' + (S.productCat === c ? ' active' : ''), onclick: () => { S.productCat = c; render(); } }, c + ' · ' + catCount(c))),
      h('button', { class: 'chip' + (S.showArchived ? ' active' : ''), onclick: () => { S.showArchived = !S.showArchived; render(); } }, 'Arxiv')),
    h('div', { class: 'list-head' },
      h('span', { class: 'small muted' }, list.length + ' məhsul'),
      select(PRODUCT_SORTS, sortBy, { class: 'sort-select', 'aria-label': 'Sırala', onchange: (e) => { S.productSort = e.target.value; render(); } })),
    list.length ? (S.productView === 'list' ? h('div', { class: 'grid-products' }, list.map(productItem)) : h('div', { class: 'pcards cols-' + S.productView }, list.map(productCard)))
      : h('div', { class: 'card empty' }, h('b', null, 'Məhsul yoxdur'), 'Yuxarıdakı düymə ilə yeni məhsul əlavə et.'));
}
function openProductDetail(p) {
  const ue = unitEconomics(p), stock = stockOf(p), sold = soldQty(p.id);
  const paid = S.sales.filter((x) => x.product_id === p.id && isPaid(x));
  const real = paid.reduce((t, x) => t + saleCalc(x).profit, 0);
  const t = marginTone(ue.margin);
  const kv = (k, v, o = {}) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, k), h('span', { class: 'num', style: 'text-align:right' + (o.color ? ';color:' + o.color : '') + (o.bold ? ';font-weight:700' : '') }, v));
  let close;
  close = openSheet(p.name, h('div', null,
    p.image_path ? heroImg(p) : null,
    h('div', { class: 'pd-head' },
      h('div', null, h('div', { class: 'small muted' }, p.sku + ' · ' + p.category), h('div', { class: 'pd-price num' }, money(p.sale_price))),
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end' }, stockPill(p), p.archived ? h('span', { class: 'pill info' }, 'Arxivdə') : null)),
    h('div', { class: 'pd-stats' },
      h('div', null, h('span', null, 'Qalıq'), h('b', { class: 'num' }, onOrder(p) ? '—' : String(stock))),
      h('div', null, h('span', null, 'Satılıb'), h('b', { class: 'num' }, String(sold))),
      h('div', null, h('span', null, '1 ədəddən'), h('b', { class: 'num', style: 'color:' + (ue.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(ue.profit))),
      h('div', null, h('span', null, 'Marja'), h('b', { class: 'num' }, h('span', { class: 'pill pm-pill ' + t }, pct(ue.margin))))),
    h('div', { class: 'pd-sec' }, 'Bir ədədin hesabı'),
    h('div', { class: 'breakdown num' },
      h('div', { class: 'line' }, h('span', null, 'Satış qiyməti'), h('span', null, money(p.sale_price))),
      h('div', { class: 'line' }, h('span', null, 'Birmarket tutur (təxmini)'), h('span', null, '−' + money(ue.ded))),
      h('div', { class: 'line strong' }, h('span', null, 'Hesaba köçür'), h('span', null, money(round2(p.sale_price - ue.ded)))),
      h('div', { class: 'line' }, h('span', null, 'Alış qiyməti'), h('span', null, '−' + money(p.purchase_price))),
      h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc'), h('span', { style: 'color:' + (ue.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(ue.profit)))),
    ue.margin != null && ue.margin < lowMargin() ? h('div', { class: 'note warn' }, `Marja ${Math.round(lowMargin() * 100)}%-dən aşağıdır (${pct(ue.margin)}). Qiyməti yoxla.`) : null,
    h('div', { class: 'pd-sec' }, 'Məlumat'),
    h('div', { class: 'card', style: 'box-shadow:none;background:var(--bg);margin-bottom:14px;padding:6px 14px' },
      p.bm_category ? kv('Birmarket kateqoriyası', p.bm_category) : null,
      kv('Komissiya', String(p.commission_pct).replace('.', ',') + '%'),
      kv('Bağlama', p.package_type),
      onOrder(p) ? kv('Necə satılır', 'Sifarişlə — topdandan gətirilir') : null,
      onOrder(p) ? null : kv('Alınıb / satılıb / qalıq', `${p.purchased_qty} / ${sold} / ${stock}`),
      onOrder(p) ? null : kv('Anbardakının alış dəyəri', money(round2(Math.max(0, stock) * p.purchase_price))),
      paid.length ? kv(`Real qazanc (${paid.length} satış, pulu köçüb)`, money(round2(real)), { color: real >= 0 ? 'var(--ok)' : 'var(--bad)', bold: true }) : null),
    h('div', { class: 'btn-row', style: 'margin-bottom:10px' },
      h('button', { class: 'btn primary', onclick: () => { close(); openSaleSheetFor(p); } }, 'Sat'),
      onOrder(p) ? null : h('button', { class: 'btn', onclick: () => { close(); openRestock(p); } }, 'Stok əlavə et')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn', onclick: () => { close(); openProductForm(p); } }, 'Redaktə et'),
      h('button', { class: 'btn ghost', onclick: async () => {
        await run(async () => { const { error } = await sb.from('products').update({ archived: !p.archived }).eq('id', p.id); if (error) throw error; p.archived = !p.archived; }, p.archived ? 'Arxivdən çıxarıldı' : 'Arxivə göndərildi');
        close(); render();
      } }, p.archived ? 'Arxivdən çıxar' : 'Arxivə at'))
  ));
}
function openSaleSheetFor(p) {
  openSaleSheet();
  const btn = [...document.querySelectorAll('#sheet-root .pick')].find((b) => b.textContent.includes(p.sku));
  if (btn) btn.click();
}
function openRestock(p) {
  const qty = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', value: '1' });
  const cost = h('input', { class: 'input', inputmode: 'decimal', value: String(p.purchase_price).replace('.', ',') });
  const date = h('input', { class: 'input', type: 'date', value: localISO() });
  const upd = h('input', { type: 'checkbox', checked: true, id: 'updcost' });
  const wallet = walletSelect();
  let close;
  close = openSheet('Stok əlavə et', h('div', null,
    h('div', { class: 'selected-product' }, productAvatar(p), h('div', null, h('div', { style: 'font-weight:700' }, p.name), h('div', { class: 'small muted' }, 'İndiki qalıq: ' + stockOf(p)))),
    h('div', { class: 'row2' }, field('Alınan say', qty), field('Alış qiyməti, 1 ədəd', cost)),
    h('div', { class: 'row2' }, field('Tarix', date), field('Hansı puldan', wallet)),
    h('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center;margin-bottom:14px' }, upd, 'Məhsulun alış qiymətini bu qiymətlə yenilə'),
    h('button', { class: 'btn primary block', onclick: async (e) => {
      const n = parseInt(qty.value, 10); const c = num(cost.value);
      if (!(n > 0)) return toast('Sayı yaz');
      e.target.disabled = true;
      try {
        await run(async () => {
          const { data: sp, error } = await sb.from('stock_purchases').insert({ product_id: p.id, qty: n, unit_cost: c ?? p.purchase_price, date: date.value || localISO(), wallet: wallet.value }).select().single(); if (error) throw error;
          S.stockPurchases.unshift({ ...sp, unit_cost: Number(sp.unit_cost) || 0 });
          localStorage.setItem('lastWallet', wallet.value);
          p.purchased_qty += n;
          if (upd.checked && c != null && c !== p.purchase_price) { const r = await sb.from('products').update({ purchase_price: c }).eq('id', p.id); if (r.error) throw r.error; p.purchase_price = c; }
        }, `+${n} ədəd əlavə edildi`);
        close(); render();
      } catch { e.target.disabled = false; }
    } }, 'Əlavə et')
  ));
}
function openProductForm(p, draft) {
  const isNew = !p;
  const d = p || { ...{ sku: nextSku(), name: '', category: S.categories[0]?.name || 'Digər', purchase_price: '', sale_price: '', commission_pct: '', package_type: 'Paket', purchased_qty: 1, min_stock: null }, ...(draft || {}) };
  const name = h('input', { class: 'input', value: d.name, placeholder: 'Məs. Led işıq 10 m' });
  const sku = h('input', { class: 'input', value: d.sku });
  const catNames = [...new Set([...S.categories.map((c) => c.name), d.category])];
  const cat = select([...catNames.map((c) => [c, c]), ['__new', '+ Yeni kateqoriya…']], d.category);
  const newCat = h('input', { class: 'input', placeholder: 'Yeni kateqoriyanın adı', maxlength: '40', style: 'display:none;margin-top:8px' });
  cat.addEventListener('change', () => { const on = cat.value === '__new'; newCat.style.display = on ? '' : 'none'; if (on) newCat.focus(); });
  const catBox = h('div', null, cat, newCat);
  const buy = h('input', { class: 'input', inputmode: 'decimal', value: String(d.purchase_price ?? '').replace('.', ','), placeholder: '0,00' });
  const sell = h('input', { class: 'input', inputmode: 'decimal', value: String(d.sale_price ?? '').replace('.', ','), placeholder: '0,00' });
  const comm = h('input', { class: 'input', inputmode: 'decimal', value: String(d.commission_pct ?? '').replace('.', ','), placeholder: 'Məs. 15' });
  let bmCat = d.bm_category || null;
  const picker = commissionPicker(bmCat, (c) => { bmCat = c ? c.label : null; if (c) { comm.value = String(c.pct).replace('.', ','); upd(); } });
  const pkg = select(PACKAGES, d.package_type);
  const qty = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '0', value: d.purchased_qty });
  const minS = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '0', value: d.min_stock ?? '', placeholder: 'Boş qala bilər' });
  let sourcing = d.sourcing || 'stock';
  const qtyRow = h('div', { class: 'row2' }, field(isNew ? 'Alınan say' : 'Cəmi alınan say', qty), field('Minimum stok', minS));
  const srcNote = h('div', { class: 'small muted', style: 'margin:-4px 0 12px' });
  const srcSeg = h('div', { class: 'seg seg-wide', style: 'margin-bottom:8px' });
  const drawSrc = () => {
    srcSeg.replaceChildren(...[['stock', 'Əldə var'], ['order', 'Sifarişlə gətirirəm']].map(([id, l]) => h('button', { type: 'button', class: sourcing === id ? 'active' : '', onclick: () => { sourcing = id; drawSrc(); } }, l)));
    qtyRow.style.display = sourcing === 'order' ? 'none' : '';
    srcNote.textContent = sourcing === 'order' ? 'Stok saxlanmır. Satanda alış qiymətini və pulu hansı kassadan verdiyini soruşacaq.' : 'Mal əlindədir, stok sayı izlənir.';
  };
  drawSrc();
  const preview = h('div');
  const upd = () => {
    const tmp = { sale_price: num(sell.value) || 0, purchase_price: num(buy.value) || 0, commission_pct: num(comm.value) || 0, package_type: pkg.value };
    const ue = unitEconomics(tmp);
    const low = ue.margin != null && ue.margin * 100 < (S.settings?.low_margin ?? 15);
    preview.replaceChildren(tmp.sale_price ? h('div', null,
      h('div', { class: 'breakdown num' },
        h('div', { class: 'line' }, h('span', null, 'Birmarket tutulması'), h('span', null, '−' + money(ue.ded))),
        dedLines(tmp.sale_price, tmp.commission_pct, 'Bank kartı', tmp.package_type),
        h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc, 1 ədəd · marja ' + pct(ue.margin)), h('span', { style: 'color:' + (ue.profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(ue.profit)))),
      low ? h('div', { class: 'note warn' }, 'Marja ' + (S.settings?.low_margin ?? 15) + '%-dən aşağıdır. Qiyməti yoxla.') : null) : '');
  };
  [buy, sell, comm].forEach((i) => i.addEventListener('input', upd)); pkg.addEventListener('change', upd);
  upd();

  // photo picker: newBlob = chosen photo, removeImg = user wants to delete the current one
  let newBlob = null, removeImg = false;
  const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const photoBox = h('div', { class: 'photo-pick' });
  const drawPhoto = () => {
    const url = newBlob ? URL.createObjectURL(newBlob) : (!removeImg && d.image_path ? imageUrl(d.image_path) : null);
    photoBox.replaceChildren(
      h('button', { type: 'button', class: 'photo-thumb', 'aria-label': 'Şəkil seç', onclick: () => fileInput.click() },
        url ? h('img', { src: url, alt: '' }) : h('span', { class: 'photo-plus' }, '+', h('small', null, 'Şəkil'))),
      h('div', { class: 'photo-actions' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => fileInput.click() }, url ? 'Şəkli dəyiş' : 'Şəkil əlavə et'),
        url ? h('button', { type: 'button', class: 'btn sm ghost', onclick: () => { newBlob = null; removeImg = true; drawPhoto(); } }, 'Sil') : null,
        h('div', { class: 'small muted' }, 'Kamera ilə çək və ya qalereyadan seç'))
    );
  };
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files && fileInput.files[0]; fileInput.value = '';
    if (!f) return;
    try { newBlob = await compressImage(f); removeImg = false; drawPhoto(); }
    catch { toast('Bu şəkli açmaq olmadı'); }
  });
  drawPhoto();

  let close;
  close = openSheet(isNew ? 'Yeni məhsul' : 'Məhsulu redaktə et', h('div', null,
    photoBox, fileInput,
    field('Məhsulun adı', name),
    h('div', { class: 'row2' }, field('SKU', sku), field('Kateqoriya', catBox)),
    h('div', { class: 'row2' }, field('Alış qiyməti (AZN)', buy), field('Satış qiyməti (AZN)', sell)),
    field('Birmarket kateqoriyası', picker, 'Seçəndə komissiya avtomatik yazılır'),
    h('div', { class: 'row2' }, field('Komissiya %', comm), pkgField(pkg)),
    field('Necə satılır', srcSeg), srcNote,
    qtyRow,
    preview,
    h('button', { class: 'btn primary block', onclick: async (e) => {
      if (!name.value.trim()) return toast('Məhsulun adını yaz');
      let catVal = cat.value;
      if (catVal === '__new') {
        catVal = newCat.value.trim().replace(/\s+/g, ' ');
        if (!catVal) { newCat.focus(); return toast('Yeni kateqoriyanın adını yaz'); }
        const ex = S.categories.find((c) => c.name.toLocaleLowerCase('az') === catVal.toLocaleLowerCase('az'));
        if (ex) catVal = ex.name;
        else {
          const { data, error } = await sb.from('categories').insert({ name: catVal }).select().single();
          if (error) return toast('Kateqoriya yaradılmadı: ' + error.message);
          S.categories.push(data); S.categories.sort((a, b) => a.name.localeCompare(b.name));
        }
      }
      const row = { name: name.value.trim(), sku: sku.value.trim() || nextSku(), category: catVal, purchase_price: num(buy.value) ?? 0, sale_price: num(sell.value) ?? 0, commission_pct: num(comm.value) ?? 0, package_type: pkg.value, bm_category: bmCat, sourcing, purchased_qty: sourcing === 'order' && isNew ? 0 : Math.max(0, parseInt(qty.value, 10) || 0), min_stock: minS.value === '' ? null : Math.max(0, parseInt(minS.value, 10) || 0) };
      if (!row.name) return toast('Məhsulun adını yaz');
      e.target.disabled = true;
      try {
        await run(async () => {
          let target;
          if (isNew) {
            const initQty = row.purchased_qty;
            const { data, error } = await sb.from('products').insert({ ...row, purchased_qty: 0 }).select().single(); if (error) throw error; target = normProduct(data); S.products.push(target);
            // the first batch is a purchase like any restock, so it shows up as money spent on goods
            if (initQty > 0) {
              const { data: sp, error: e2 } = await sb.from('stock_purchases').insert({ product_id: target.id, qty: initQty, unit_cost: row.purchase_price, date: localISO(), wallet: localStorage.getItem('lastWallet') || 'bank' }).select().single(); if (e2) throw e2;
              S.stockPurchases.unshift({ ...sp, unit_cost: Number(sp.unit_cost) || 0 }); target.purchased_qty = initQty;
            }
          }
          else { const { data, error } = await sb.from('products').update(row).eq('id', p.id).select().single(); if (error) throw error; Object.assign(p, normProduct(data)); target = p; }
          if (newBlob || removeImg) {
            const old = target.image_path, oldT = target.thumb_path;
            const path = newBlob ? await uploadProductImage(target.id, newBlob) : null;
            const thumb = newBlob ? await uploadProductImage(target.id, await makeThumb(newBlob), '-t') : null;
            const { error } = await sb.from('products').update({ image_path: path, thumb_path: thumb }).eq('id', target.id); if (error) throw error;
            target.image_path = path; target.thumb_path = thumb;
            if (old && old !== path) removeProductImage(old, oldT).catch(() => {});
          }
        }, isNew ? 'Məhsul əlavə edildi' : 'Yadda saxlandı');
        close(); render();
      } catch (err) { e.target.disabled = false; if (/duplicate|unique/i.test(err.message || '')) toast('Bu SKU artıq var'); }
    } }, isNew ? 'Əlavə et' : 'Yadda saxla')
  ));
}

/* ---------- Expenses ---------- */
function expenseCard(e) {
  return h('button', { class: 'pcard', onclick: () => openExpenseForm(e) },
    h('div', { class: 'pcard-photo noimg exp' }, initials(e.type)),
    h('div', { class: 'pcard-body' },
      h('div', { class: 'pcard-title' }, e.type),
      h('div', { class: 'item-sub num sale-date' }, fmtDate(e.date)),
      e.description ? h('div', { class: 'item-sub exp-desc' }, e.description) : null,
      h('div', { class: 'pcard-price' }, h('span', { class: 'item-amount num' }, '−' + money(e.amount))))
  );
}
function viewExpenses() {
  const cur = periodRange('month'), prevR = cur.prev;
  const tot = (list) => round2(list.reduce((t, e) => t + e.amount, 0));
  const monthTotal = tot(S.expenses.filter((e) => inRange(e.date, cur)));
  const prevTotal = tot(S.expenses.filter((e) => inRange(e.date, prevR)));
  const allTotal = tot(S.expenses);
  const per = S.expPeriod || 'all';
  const range = per === 'month' ? cur : per === 'prev' ? { ...prevR, label: MONTHS[Number(prevR.from.slice(5, 7)) - 1] + ' ' + prevR.from.slice(0, 4) } : periodRange('all');
  const inPer = S.expenses.filter((e) => inRange(e.date, range));
  const byType = [...inPer.reduce((m, e) => m.set(e.type, round2((m.get(e.type) || 0) + e.amount)), new Map())].sort((x, y) => y[1] - x[1]);
  if (S.expType && !byType.some(([t]) => t === S.expType)) S.expType = null;
  const list = inPer.filter((e) => !S.expType || e.type === S.expType);
  const perTotal = tot(inPer);
  const summary = h('div', { class: 'card exp-sum' },
    h('div', { class: 'exp-sum-top' },
      h('div', null, h('div', { class: 'small muted' }, 'Bu ay · ' + cur.label), h('div', { class: 'exp-big num' }, money(monthTotal)),
        prevTotal || monthTotal ? h('div', { class: 'small muted', style: 'margin-top:2px' }, 'Keçən ay ' + money(prevTotal), ' ', delta(monthTotal, prevTotal) && prevTotal ? h('span', { class: 'delta ' + (monthTotal <= prevTotal ? 'up' : 'down') }, (monthTotal >= prevTotal ? '↑ ' : '↓ ') + pct(Math.abs(monthTotal - prevTotal) / prevTotal)) : null) : null),
      h('div', { class: 'exp-all' }, h('div', { class: 'small muted' }, 'Bütün dövr'), h('div', { class: 'num', style: 'font-weight:700;font-size:17px' }, money(allTotal)), h('div', { class: 'small muted' }, S.expenses.length + ' xərc'))),
    byType.length ? h('div', { class: 'exp-types' },
      h('div', { class: 'small muted', style: 'font-weight:600;margin-bottom:4px' }, 'Növlər üzrə · ' + range.label),
      byType.map(([t, v]) => h('button', { class: 'hbar exp-hbar' + (S.expType === t ? ' on' : ''), onclick: () => { S.expType = S.expType === t ? null : t; render(); } },
        h('div', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left' }, t),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(2, v / (byType[0][1] || 1) * 100)}%` })),
        h('div', { class: 'num' }, money(v), h('span', { class: 'muted', style: 'font-size:11.5px;margin-left:6px' }, pct(perTotal ? v / perTotal : null)))))) : null);
  const chips = h('div', { class: 'chips' },
    [['month', 'Bu ay'], ['prev', 'Keçən ay'], ['all', 'Bütün dövr']].map(([id, l]) => h('button', { class: 'chip' + (per === id ? ' active' : ''), onclick: () => { S.expPeriod = id; render(); } }, l)),
    S.expType ? h('button', { class: 'chip active', onclick: () => { S.expType = null; render(); } }, S.expType + ' ✕') : null);
  const row = (e) => h('button', { class: 'item', onclick: () => openExpenseForm(e) },
    h('div', { class: 'avatar' }, initials(e.type)),
    h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, e.type), h('div', { class: 'item-sub' }, fmtDate(e.date) + ' · ' + WLABEL[e.wallet || 'bank'] + (e.description ? ' · ' + e.description : ''))),
    h('div', { class: 'item-right' }, h('div', { class: 'item-amount num' }, '−' + money(e.amount))));
  let body;
  if (!S.expenses.length) body = h('div', { class: 'card empty' }, h('b', null, 'Xərc yoxdur'), 'Reklam, qablaşdırma kimi xərcləri əlavə et ki, xalis mənfəət düz hesablansın.');
  else if (!list.length) body = h('div', { class: 'card empty' }, 'Bu dövrdə xərc yoxdur.');
  else if (S.expenseView !== 'list') body = h('div', { class: 'pcards cols-' + S.expenseView }, list.map(expenseCard));
  else {
    const groups = [...list.reduce((m, e) => { const k = e.date.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(e); return m; }, new Map())];
    body = h('div', null, groups.map(([k, es]) => h('div', { class: 'exp-group' },
      h('div', { class: 'exp-gh' }, h('span', null, MONTHS[Number(k.slice(5)) - 1] + ' ' + k.slice(0, 4)), h('span', { class: 'num' }, es.length + ' xərc · −' + money(tot(es)))),
      h('div', { class: 'list' }, es.map(row)))));
  }
  return h('div', null,
    topbar('Xərclər', viewToggle('expenseView')),
    summary,
    h('button', { class: 'btn primary block add-wide', style: 'margin-top:12px', onclick: () => openExpenseForm() }, icon('plus'), 'Yeni xərc əlavə et'),
    h('div', { class: 'exp-tools' }, chips),
    h('div', { class: 'section', style: 'margin-top:12px' }, body));
}
function openExpenseForm(e) {
  const types = [...new Set([...EXPENSE_TYPES, ...S.expenses.map((x) => x.type).filter(Boolean)])];
  const type = select([...types.map((t) => [t, t]), ['__new', '+ Yeni növ…']], e?.type || 'Reklam');
  const newType = h('input', { class: 'input', placeholder: 'Yeni növün adı', maxlength: '40', style: 'display:none;margin-top:8px' });
  type.addEventListener('change', () => { const on = type.value === '__new'; newType.style.display = on ? '' : 'none'; if (on) newType.focus(); });
  const amount = h('input', { class: 'input', inputmode: 'decimal', value: e ? String(e.amount).replace('.', ',') : '', placeholder: '0,00' });
  const date = h('input', { class: 'input', type: 'date', value: e?.date || localISO() });
  const desc = h('input', { class: 'input', value: e?.description || '', placeholder: 'Məs. TikTok reklamı' });
  const wallet = walletSelect(e?.wallet);
  let close;
  close = openSheet(e ? 'Xərci redaktə et' : 'Yeni xərc', h('div', null,
    h('div', { class: 'row2' }, field('Növ', h('div', null, type, newType)), field('Məbləğ (AZN)', amount)),
    h('div', { class: 'row2' }, field('Tarix', date), field('Hansı puldan', wallet)),
    field('Təsvir', desc),
    h('button', { class: 'btn primary block', style: 'margin-bottom:10px', onclick: async (ev) => {
      const a = num(amount.value); if (!(a > 0)) return toast('Məbləği yaz');
      let tv = type.value;
      if (tv === '__new') {
        tv = newType.value.trim().replace(/\s+/g, ' ');
        if (!tv) { newType.focus(); return toast('Yeni növün adını yaz'); }
        tv = types.find((t) => t.toLocaleLowerCase('az') === tv.toLocaleLowerCase('az')) || tv;
      }
      ev.target.disabled = true;
      const row = { type: tv, amount: round2(a), date: date.value || localISO(), description: desc.value.trim() || null, wallet: wallet.value };
      localStorage.setItem('lastWallet', wallet.value);
      try {
        await run(async () => {
          if (e) { const { error } = await sb.from('expenses').update(row).eq('id', e.id); if (error) throw error; Object.assign(e, row); }
          else { const { data, error } = await sb.from('expenses').insert(row).select().single(); if (error) throw error; S.expenses.unshift({ ...data, amount: Number(data.amount) }); }
          S.expenses.sort((x, y) => y.date.localeCompare(x.date));
        }, 'Yadda saxlandı');
        close(); render();
      } catch { ev.target.disabled = false; }
    } }, 'Yadda saxla'),
    e ? h('button', { class: 'btn danger block', onclick: () => { close(); confirmSheet('Xərci sil?', 'Bu xərc silinəcək.', 'Sil', async () => {
      await run(async () => { const { error } = await sb.from('expenses').delete().eq('id', e.id); if (error) throw error; S.expenses = S.expenses.filter((x) => x.id !== e.id); }, 'Silindi'); render();
    }); } }, 'Sil') : null
  ));
}

/* ---------- Kassa: bank account and cash ---------- */
const WALLETS = [['bank', 'Bank hesabı'], ['cash', 'Nağd']];
const WLABEL = { bank: 'Bank', cash: 'Nağd' };
function walletSelect(v) { return select(WALLETS, v || localStorage.getItem('lastWallet') || 'bank'); }
// Birmarket pays into the bank; a direct sale lands where the buyer paid
const saleWallet = (s) => (isDirect(s) && s.payment_method === 'Nağd' ? 'cash' : 'bank');
const MOVE_LABEL = { deposit: 'Pul qoyuldu', withdraw: 'Pul götürüldü', transfer: 'Köçürmə', adjust: 'Balans düzəlişi' };
// Every movement of money, newest first. One Birmarket order paid out together is one line.
function cashFlows() {
  const f = [];
  const orders = new Map();
  for (const s of S.sales) {
    if (!isPaid(s)) continue;
    const c = saleCalc(s), w = saleWallet(s), key = (s.order_id || s.id) + '|' + s.payout_date + '|' + w;
    const o = orders.get(key);
    if (o) { o.amount = round2(o.amount + c.payout); o.names.push(c.product.name || 'məhsul'); continue; }
    orders.set(key, { date: s.payout_date, wallet: w, amount: c.payout, src: isDirect(s) ? 'direct' : 'payout', names: [c.product.name || 'məhsul'], ref: s, at: s.created_at });
  }
  for (const o of orders.values()) f.push({ ...o, title: o.src === 'direct' ? 'Əldən satış' : 'Birmarket köçürməsi', sub: o.names.join(', ') });
  for (const e of S.expenses) f.push({ date: e.date, wallet: e.wallet || 'bank', amount: -e.amount, src: 'expense', title: 'Xərc · ' + e.type, sub: e.description || '', ref: e, at: e.created_at });
  // goods bought from the wholesaler for a given order
  for (const s of S.sales) {
    if (!s.buy_wallet || VOID.includes(s.status)) continue;
    const v = round2(s.qty * (s.unit_cost || 0)); if (!v) continue;
    const p = productById(s.product_id);
    f.push({ date: s.date, wallet: s.buy_wallet, amount: -v, src: 'orderbuy', title: 'Mal alışı · sifariş üçün', sub: `${p ? p.name : 'məhsul'} · ${s.qty} əd.`, ref: s, at: s.created_at });
  }
  for (const sp of S.stockPurchases) {
    if (sp.kind === 'count') continue;
    const p = S.products.find((x) => x.id === sp.product_id);
    const v = round2(sp.qty * (sp.unit_cost || 0)); if (!v) continue;
    f.push({ date: sp.date, wallet: sp.wallet || 'bank', amount: -v, src: 'stock', title: 'Mal alışı', sub: `${p ? p.name : 'məhsul'} · ${sp.qty} əd.`, ref: sp, at: sp.created_at });
  }
  for (const m of S.cashMoves || []) {
    const sub = [m.person, m.note].filter(Boolean).join(' · ');
    if (m.kind === 'transfer') f.push({ date: m.date, wallet: m.wallet, to: m.to_wallet, amount: m.amount, src: 'transfer', title: `${WLABEL[m.wallet]} → ${WLABEL[m.to_wallet]}`, sub, ref: m, at: m.created_at });
    else f.push({ date: m.date, wallet: m.wallet, amount: m.kind === 'withdraw' ? -m.amount : m.amount, src: m.kind, title: MOVE_LABEL[m.kind], sub, ref: m, at: m.created_at });
  }
  return f.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.at || '').localeCompare(String(a.at || '')));
}
// what a flow does to one pocket
function flowIn(fl, w) {
  if (fl.src === 'transfer') return fl.wallet === w ? -fl.amount : fl.to === w ? fl.amount : 0;
  return fl.wallet === w ? fl.amount : 0;
}
function balances(flows = cashFlows()) {
  const b = { bank: 0, cash: 0 };
  for (const fl of flows) { b.bank += flowIn(fl, 'bank'); b.cash += flowIn(fl, 'cash'); }
  b.bank = round2(b.bank); b.cash = round2(b.cash); b.total = round2(b.bank + b.cash);
  return b;
}
function cashCard() {
  const b = balances(), exp = expectedSummary();
  const set = (S.cashMoves || []).length > 0;
  const cell = (k, v, cls) => h('div', { class: 'cash-cell' + (cls ? ' ' + cls : '') }, h('span', null, k), h('b', { class: 'num' + (v < 0 ? ' neg' : '') }, money(v)));
  return h('button', { class: 'card cash-card', onclick: () => go('cash') },
    h('div', { class: 'section-title' }, h('span', { class: 'cash-title' }, icon('cash'), 'Kassa'), h('span', { class: 'small muted', style: 'font-weight:500' }, set ? 'Ətraflı ›' : 'Qur ›')),
    set ? h('div', { class: 'cash-cells' }, cell('Bank hesabı', b.bank), cell('Nağd', b.cash), cell('Cəmi', b.total, 'total'))
      : h('div', { class: 'small muted' }, 'Bankda və əlində nə qədər pul olduğunu bir dəfə yaz, sonra kassa özü hesablanacaq.'),
    set && exp.payout ? h('div', { class: 'small muted', style: 'margin-top:8px' }, `Yolda: +${money(exp.payout)} Birmarket köçürməsi gözlənilir`) : null);
}
function viewCash() {
  const flows = cashFlows(), b = balances(flows), exp = expectedSummary();
  const moves = S.cashMoves || [];
  const can = canEdit();
  const wf = S.cashWallet || 'all';
  const act = (id, l, fn) => h('button', { class: 'btn cash-act', onclick: fn }, l);
  const hero = h('div', { class: 'kpi hero cash-hero' },
    h('div', { class: 'label' }, 'Kassada cəmi'),
    h('div', { class: 'value num' }, money(b.total)),
    h('div', { class: 'hero-stats cash-hs' },
      h('div', null, h('span', null, 'Bank hesabı'), h('b', { class: 'num' }, money(b.bank))),
      h('div', null, h('span', null, 'Nağd'), h('b', { class: 'num' }, money(b.cash))),
      h('div', null, h('span', null, 'Yolda (Birmarket)'), h('b', { class: 'num' }, '+' + money(exp.payout)))));
  const setup = !moves.length ? h('div', { class: 'card section cash-setup' },
    h('div', { class: 'section-title' }, 'Başlanğıc qalıq'),
    h('p', { class: 'small muted', style: 'margin-top:0' }, 'Bank tətbiqinə bir dəfə bax və indi hesabda və əlində nə qədər pul olduğunu yaz. Bundan sonra satışlar, köçürmələr, mal alışı və xərclər kassanı özü dəyişəcək.'),
    can ? setupForm(b) : h('div', { class: 'small muted' }, 'Bunu mağazanın sahibi və ya redaktə icazəsi olan edə bilər.')) : null;
  const actions = can && moves.length ? h('div', { class: 'cash-acts section' },
    act('in', '+ Pul qoy', () => openMoveForm('deposit')),
    act('out', '− Pul götür', () => openMoveForm('withdraw')),
    act('tr', '⇄ Bank ↔ Nağd', () => openMoveForm('transfer')),
    act('adj', 'Balansı düzəlt', () => openAdjust(b))) : null;
  // money put in / taken out, per person
  const people = [...moves.filter((m) => m.kind === 'deposit' || m.kind === 'withdraw').reduce((mp, m) => {
    const k = (!m.person || m.person === 'Mən') ? myName() : m.person; const o = mp.get(k) || { in: 0, out: 0 };
    if (m.kind === 'deposit') o.in = round2(o.in + m.amount); else o.out = round2(o.out + m.amount);
    return mp.set(k, o);
  }, new Map())];
  const peopleCard = people.length ? h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Kim nə qədər qoyub / götürüb'),
    h('div', { class: 'breakdown num' }, people.map(([k, o]) => h('div', { class: 'line' },
      h('span', null, k), h('span', null,
        o.in ? h('span', { style: 'color:var(--ok)' }, 'qoyub +' + money(o.in)) : null,
        o.in && o.out ? '  ·  ' : null,
        o.out ? h('span', null, 'götürüb −' + money(o.out)) : null)))),
    h('div', { class: 'small muted', style: 'margin-top:6px' }, 'Satışdan gələn pul burada sayılmır, yalnız özünüzdən qoyduğunuz və götürdüyünüz.')) : null;
  // this month in and out
  const mr = periodRange('month');
  const inMonth = flows.filter((fl) => inRange(fl.date, mr) && fl.src !== 'transfer' && fl.src !== 'adjust');
  const mIn = round2(inMonth.filter((fl) => fl.amount > 0).reduce((t, fl) => t + fl.amount, 0));
  const mOut = round2(-inMonth.filter((fl) => fl.amount < 0).reduce((t, fl) => t + fl.amount, 0));
  const monthCard = h('div', { class: 'card section cash-month' },
    h('div', null, h('span', { class: 'small muted' }, 'Bu ay daxil olan'), h('b', { class: 'num', style: 'color:var(--ok)' }, '+' + money(mIn))),
    h('div', null, h('span', { class: 'small muted' }, 'Bu ay çıxan'), h('b', { class: 'num' }, '−' + money(mOut))),
    h('div', null, h('span', { class: 'small muted' }, 'Fərq'), h('b', { class: 'num', style: 'color:' + (mIn - mOut >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(round2(mIn - mOut)))));
  const shown = flows.filter((fl) => wf === 'all' || flowIn(fl, wf) !== 0);
  const lim = S.cashAll ? shown : shown.slice(0, 40);
  const groups = [...lim.reduce((m, fl) => { if (!m.has(fl.date)) m.set(fl.date, []); m.get(fl.date).push(fl); return m; }, new Map())];
  const dot = { payout: 'ok', direct: 'direct', expense: 'bad', stock: 'warn', orderbuy: 'warn', deposit: 'ok', withdraw: 'bad', transfer: 'info', adjust: 'muted' };
  const row = (fl) => {
    const v = wf === 'all' ? (fl.src === 'transfer' ? 0 : fl.amount) : flowIn(fl, wf);
    const manual = ['deposit', 'withdraw', 'transfer', 'adjust'].includes(fl.src);
    const open = manual ? (can ? () => openMoveForm(fl.ref.kind, fl.ref) : null)
      : fl.src === 'expense' ? (can ? () => openExpenseForm(fl.ref) : null)
      : fl.src === 'payout' || fl.src === 'direct' || fl.src === 'orderbuy' ? () => (isDirect(fl.ref) ? openDirectDetail(fl.ref) : openSaleDetail(fl.ref)) : null;
    return h(open ? 'button' : 'div', { class: 'cash-row', onclick: open },
      h('span', { class: 'cash-dot ' + dot[fl.src] }),
      h('div', { class: 'item-main' }, h('div', { class: 'cash-row-t' }, fl.title), h('div', { class: 'item-sub' }, (fl.src === 'transfer' ? '' : WLABEL[fl.wallet] + (fl.sub ? ' · ' : '')) + (fl.sub || ''))),
      h('b', { class: 'num cash-amt' + (v > 0 ? ' pos' : v < 0 ? ' neg' : '') }, fl.src === 'transfer' && wf === 'all' ? money(fl.amount) : (v > 0 ? '+' : v < 0 ? '−' : '') + money(Math.abs(v))));
  };
  const hist = h('div', { class: 'section' },
    h('div', { class: 'list-head' }, h('div', { class: 'section-title', style: 'margin:0' }, 'Hərəkətlər'),
      h('div', { class: 'seg' }, [['all', 'Hamısı'], ['bank', 'Bank'], ['cash', 'Nağd']].map(([id, l]) => h('button', { class: wf === id ? 'active' : '', onclick: () => { S.cashWallet = id; render(); } }, l)))),
    groups.length ? h('div', { class: 'card cash-hist' }, groups.map(([d, fs]) => h('div', { class: 'cash-day' },
      h('div', { class: 'cash-dh' }, dayLabel(d)), fs.map(row))))
      : h('div', { class: 'card empty' }, 'Hələ hərəkət yoxdur.'),
    shown.length > 40 ? h('button', { class: 'link small', style: 'margin-top:8px', onclick: () => { S.cashAll = !S.cashAll; render(); } }, S.cashAll ? 'Daha az göstər' : `Hamısını göstər (${shown.length})`) : null);
  return h('div', null, topbar('Kassa'),
    moves.length ? hero : null, setup, actions, moves.length ? monthCard : null, peopleCard, hist,
    h('div', { class: 'small muted', style: 'margin-top:12px' }, 'Birmarket köçürmələri bank hesabına yazılır (sifarişdə "Pul köçdü" qeyd olunanda). Əldən satış: nağd ödəniş — nağda, kart və köçürmə — banka. Mal alışı və xərclərdə hansı puldan ödədiyini seçirsən. Bank tətbiqindəki rəqəmlə fərq olsa, "Balansı düzəlt" ilə bərabərləşdir.'));
}
function setupForm(b) {
  const bank = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00' });
  const cash = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00' });
  return h('div', null,
    h('div', { class: 'row2' }, field('Bank hesabında (AZN)', bank), field('Nağd, əlində (AZN)', cash)),
    h('button', { class: 'btn primary block', onclick: async (ev) => {
      const vb = num(bank.value), vc = num(cash.value);
      if (vb == null && vc == null) return toast('Ən azı birini yaz');
      ev.target.disabled = true;
      try {
        await run(async () => {
          const rows = [['bank', vb], ['cash', vc]].filter(([, v]) => v != null).map(([w, v]) => ({ kind: 'adjust', wallet: w, amount: round2(v - b[w]), note: 'Başlanğıc qalıq', date: localISO() }));
          const { data, error } = await sb.from('cash_moves').insert(rows).select(); if (error) throw error;
          S.cashMoves = [...data.map((m) => ({ ...m, amount: Number(m.amount) })), ...(S.cashMoves || [])];
        }, 'Kassa quruldu');
        render();
      } catch { ev.target.disabled = false; }
    } }, 'Yadda saxla'));
}
// taking cash out with the business card at a Birbank ATM: 0.5% (at least 1 AZN) + 1% tax on the amount
const cashOutFee = (a) => a > 0 ? round2(Math.max(1, a * 0.005) + a * 0.01) : 0;
function openMoveForm(kind, m) {
  const feeRow = m ? S.expenses.find((x) => x.move_id === m.id) : null;
  let feeTouched = !!m;
  const titles = { deposit: 'Pul qoy', withdraw: 'Pul götür', transfer: 'Bank ↔ Nağd', adjust: 'Balans düzəlişi' };
  const amount = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: m ? String(Math.abs(m.amount)).replace('.', ',') : '' });
  const date = h('input', { class: 'input', type: 'date', value: m?.date || localISO() });
  const wallet = walletSelect(m?.wallet);
  const dir = select([['bank', 'Bankdan → nağda (nağdlaşdırma)'], ['cash', 'Nağddan → banka (hesaba qoyma)']], m?.wallet || 'bank');
  const names = [...new Set([myName(), ...Object.values(S.settings?.people || {}), ...(S.cashMoves || []).map((x) => x.person).filter((x) => x && x !== 'Mən')])];
  const dl = h('datalist', { id: 'cash-people' }, names.map((n) => h('option', { value: n })));
  const person = h('input', { class: 'input', list: 'cash-people', value: (!m?.person || m.person === 'Mən') ? myName() : m.person, maxlength: '40' });
  const note = h('input', { class: 'input', value: m?.note || '', placeholder: kind === 'deposit' ? 'Məs. mal almaq üçün' : kind === 'withdraw' ? 'Məs. şəxsi ehtiyac' : 'Qeyd', maxlength: '120' });
  const fee = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: feeRow ? String(feeRow.amount).replace('.', ',') : '' });
  const feeInfo = h('div', { class: 'small muted', style: 'margin:-4px 0 12px' });
  const feeBox = h('div', null, field('Bank komissiyası (AZN)', fee, 'Özü hesablanır: 0,5% (ən azı 1 ₼) + 1% vergi. Bank başqa məbləğ tutubsa, düzəlt.'), feeInfo);
  const feeUpd = () => {
    const out = kind === 'transfer' && dir.value === 'bank', a = num(amount.value) || 0;
    feeBox.style.display = out ? '' : 'none';
    if (!feeTouched) fee.value = a > 0 ? cashOutFee(a).toFixed(2).replace('.', ',') : '';
    feeInfo.textContent = a > 0 ? `Bankdan cəmi çıxır: ${money(round2(a + (num(fee.value) || 0)))} · Nağda gəlir: ${money(a)}` : '';
  };
  fee.addEventListener('input', () => { feeTouched = true; feeUpd(); });
  amount.addEventListener('input', feeUpd); dir.addEventListener('change', feeUpd); feeUpd();
  // keep the fee expense in step with its transfer
  const syncFee = async (mv) => {
    const v = mv.kind === 'transfer' && mv.wallet === 'bank' ? round2(num(fee.value) || 0) : 0;
    if (v > 0) {
      const er = { type: 'Bank komissiyası', amount: v, date: mv.date, wallet: 'bank', description: 'Nağdlaşdırma · ' + money(Number(mv.amount)), move_id: mv.id };
      if (feeRow) { const { error } = await sb.from('expenses').update(er).eq('id', feeRow.id); if (error) throw error; Object.assign(feeRow, er); }
      else { const { data, error } = await sb.from('expenses').insert(er).select().single(); if (error) throw error; S.expenses.unshift({ ...data, amount: Number(data.amount) }); }
      S.expenses.sort((x, y) => y.date.localeCompare(x.date));
    } else if (feeRow) { const { error } = await sb.from('expenses').delete().eq('id', feeRow.id); if (error) throw error; S.expenses = S.expenses.filter((x) => x.id !== feeRow.id); }
  };
  let close;
  const save = async (ev) => {
    let a = num(amount.value);
    if (kind === 'transfer' && dir.value === 'bank' && (num(fee.value) || 0) < 0) return toast('Komissiya mənfi ola bilməz');
    if (kind === 'adjust' ? !a : !(a > 0)) return toast('Məbləği yaz');
    const row = { kind, amount: round2(a), date: date.value || localISO(), note: note.value.trim() || null, person: null, wallet: wallet.value, to_wallet: null };
    if (kind === 'transfer') { row.wallet = dir.value; row.to_wallet = dir.value === 'bank' ? 'cash' : 'bank'; }
    if (kind === 'deposit' || kind === 'withdraw') row.person = person.value.trim() || myName();
    ev.target.disabled = true;
    try {
      await run(async () => {
        if (m) { const { error } = await sb.from('cash_moves').update(row).eq('id', m.id); if (error) throw error; Object.assign(m, row); await syncFee(m); }
        else {
          const { data, error } = await sb.from('cash_moves').insert(row).select().single(); if (error) throw error;
          // no half-saved withdrawal: without its fee the bank balance would be wrong
          try { await syncFee(data); } catch (err) { await sb.from('cash_moves').delete().eq('id', data.id); throw err; }
          S.cashMoves.unshift({ ...data, amount: Number(data.amount) });
        }
      }, 'Yadda saxlandı');
      close(); render();
    } catch { ev.target.disabled = false; }
  };
  close = openSheet((m ? 'Redaktə: ' : '') + titles[kind], h('div', null,
    kind === 'transfer' ? field('İstiqamət', dir) : null,
    h('div', { class: 'row2' }, field(kind === 'adjust' ? 'Fərq (AZN, ± ilə)' : 'Məbləğ (AZN)', amount), kind === 'transfer' ? field('Tarix', date) : field(kind === 'deposit' ? 'Hara' : 'Haradan', wallet)),
    kind === 'deposit' || kind === 'withdraw' ? h('div', { class: 'row2' }, field(kind === 'deposit' ? 'Kim qoydu' : 'Kim götürdü', h('div', null, person, dl)), field('Tarix', date)) : kind === 'adjust' ? field('Tarix', date) : null,
    kind === 'transfer' ? feeBox : null,
    field('Qeyd', note),
    h('button', { class: 'btn primary block', style: 'margin-bottom:10px', onclick: save }, 'Yadda saxla'),
    m ? h('button', { class: 'btn danger block', onclick: () => { close(); confirmSheet('Silinsin?', feeRow ? 'Bu köçürmə və onun bank komissiyası silinəcək.' : 'Bu kassa hərəkəti silinəcək.', 'Sil', async () => {
      await run(async () => { if (feeRow) { const r = await sb.from('expenses').delete().eq('id', feeRow.id); if (r.error) throw r.error; S.expenses = S.expenses.filter((x) => x.id !== feeRow.id); } const { error } = await sb.from('cash_moves').delete().eq('id', m.id); if (error) throw error; S.cashMoves = S.cashMoves.filter((x) => x.id !== m.id); }, 'Silindi'); render();
    }); } }, 'Sil') : null));
}
function openAdjust(b) {
  const wallet = walletSelect('bank');
  const real = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00' });
  const info = h('div', { class: 'small muted', style: 'margin:-4px 0 12px' });
  const upd = () => { const w = wallet.value, v = num(real.value); info.textContent = `Tətbiqdə: ${money(b[w])}` + (v != null ? ` · fərq ${v - b[w] >= 0 ? '+' : ''}${money(round2(v - b[w]))}` : ''); };
  wallet.addEventListener('change', upd); real.addEventListener('input', upd); upd();
  let close;
  close = openSheet('Balansı düzəlt', h('div', null,
    h('p', { class: 'small muted', style: 'margin-top:0' }, 'Bank tətbiqində və ya əlində olan real məbləği yaz. Fərq "Balans düzəlişi" kimi yazılacaq.'),
    h('div', { class: 'row2' }, field('Hansı', wallet), field('Real qalıq (AZN)', real)),
    info,
    h('button', { class: 'btn primary block', onclick: async (ev) => {
      const v = num(real.value); if (v == null) return toast('Məbləği yaz');
      const d = round2(v - b[wallet.value]); if (!d) { close(); return toast('Fərq yoxdur, hər şey düzdür'); }
      ev.target.disabled = true;
      try {
        await run(async () => { const { data, error } = await sb.from('cash_moves').insert({ kind: 'adjust', wallet: wallet.value, amount: d, note: 'Real qalığa uyğunlaşdırıldı', date: localISO() }).select().single(); if (error) throw error; S.cashMoves.unshift({ ...data, amount: Number(data.amount) }); }, 'Düzəldildi');
        close(); render();
      } catch { ev.target.disabled = false; }
    } }, 'Düzəlt')));
}

/* ---------- Calculator ---------- */
function viewCalc() {
  const mode = S.calcMode || 'find';
  const buy = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: S.calcBuy || '' });
  const comm = h('input', { class: 'input', inputmode: 'decimal', value: S.calcComm || '15' });
  const picker = commissionPicker(null, (c) => { if (c) { comm.value = String(c.pct).replace('.', ','); S.calcComm = comm.value; calc(); } });
  const pkg = select(PACKAGES, S.calcPkg || 'Paket');
  const method = select(Object.keys(fees()), S.calcMethod || 'Bank kartı');
  const margin = h('input', { class: 'input', inputmode: 'decimal', value: S.calcMargin || '30' });
  const priceIn = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: S.calcPrice || '' });
  const out = h('div', { class: 'calc-cards' });
  const tone = (m) => marginTone(m);
  // one price, fully broken down: what Birmarket keeps, what arrives, what is left
  const resultCard = (title, P, b, c, f, extra) => {
    const ded = estDeduction(P, c, method.value, pkg.value), arrive = round2(P - ded), profit = round2(arrive - b), m = arrive > 0 ? profit / arrive : null;
    return h('div', { class: 'card calc-res' },
      h('div', { class: 'calc-res-top' },
        h('div', null, h('div', { class: 'small muted' }, title), h('div', { class: 'calc-price num' }, money(P))),
        h('div', { style: 'text-align:right' }, h('div', { class: 'small muted' }, 'Xalis qazanc'), h('div', { class: 'num', style: 'font-size:20px;font-weight:800;color:' + (profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(profit)), h('span', { class: 'pill ' + tone(m) }, 'marja ' + pct(m)))),
      h('div', { class: 'breakdown num', style: 'margin:12px 0 0' },
        h('div', { class: 'line' }, h('span', null, 'Satış qiyməti'), h('span', null, money(P))),
        h('div', { class: 'line sub' }, h('span', null, `Komissiya ${String(c).replace('.', ',')}%`), h('span', null, '−' + money(round2(P * c / 100)))),
        h('div', { class: 'line sub' }, h('span', null, `Ödəniş haqqı ${String(f).replace('.', ',')}%`), h('span', null, '−' + money(round2(P * f / 100)))),
        h('div', { class: 'line sub' }, h('span', null, `Logistika (${pkg.value})`), h('span', null, '−' + money(deliveryFee(P, pkg.value)))),
        h('div', { class: 'line strong' }, h('span', null, 'Hesaba köçür'), h('span', null, money(arrive))),
        h('div', { class: 'line' }, h('span', null, 'Alış qiyməti'), h('span', null, '−' + money(b))),
        h('div', { class: 'line total' }, h('span', null, 'Xalis qazanc'), h('span', { style: 'color:' + (profit >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(profit)))),
      extra || null);
  };
  const calc = () => {
    S.calcBuy = buy.value; S.calcComm = comm.value; S.calcMargin = margin.value; S.calcPrice = priceIn.value; S.calcPkg = pkg.value; S.calcMethod = method.value;
    const b = num(buy.value), c = num(comm.value) || 0, m = (num(margin.value) || 0) / 100;
    const f = fees()[method.value] ?? 1.5;
    if (!(b > 0)) { out.replaceChildren(h('div', { class: 'card empty' }, 'Alış qiymətini yaz, nəticə burada görünəcək.')); return; }
    if (mode === 'check') {
      const P = num(priceIn.value);
      if (!(P > 0)) { out.replaceChildren(h('div', { class: 'card empty' }, 'Satmaq istədiyin qiyməti yaz.')); return; }
      out.replaceChildren(resultCard('Bu qiymətə satsan', P, b, c, f));
      return;
    }
    // margin is on the money that arrives: (P − deduction) − buy = m × (P − deduction)
    if (m >= 1) { out.replaceChildren(h('div', { class: 'note bad' }, 'Marja 100%-dən az olmalıdır.')); return; }
    const k = 1 - (c + f) / 100;
    if (k <= 0) { out.replaceChildren(h('div', { class: 'note bad' }, 'Komissiya və ödəniş haqqı 100%-dən çoxdur.')); return; }
    const need = b / (1 - m);
    const ts = tiers();
    let price = null;
    for (let i = 0; i < ts.length; i++) {
      const p = (need + Number(ts[i][pkg.value] ?? 0)) / k;
      const lo = Number(ts[i].min), hi = i + 1 < ts.length ? Number(ts[i + 1].min) : Infinity;
      if (p >= lo && p < hi) { price = p; break; }
    }
    if (price == null) price = (need + deliveryFee(need / k, pkg.value)) / k;
    price = Math.ceil(price * 100) / 100;
    const nice = Math.ceil(price) - 0.01 >= price ? Math.ceil(price) - 0.01 : Math.ceil(price) + 0.99;
    out.replaceChildren(
      resultCard(`${pct(m)} marja üçün minimum qiymət`, price, b, c, f),
      nice !== price ? resultCard('Yuvarlaq qiymət (tövsiyə)', nice, b, c, f) : null);
  };
  [buy, comm, margin, priceIn].forEach((i) => i.addEventListener('input', calc)); [pkg, method].forEach((i) => i.addEventListener('change', calc));
  calc();
  return h('div', null, topbar('Qiymət kalkulyatoru'),
    h('div', { class: 'seg seg-wide set-tabs' }, [['find', 'Qiymət tap'], ['check', 'Qazancı yoxla']].map(([id, l]) =>
      h('button', { class: mode === id ? 'active' : '', onclick: () => { S.calcMode = id; render(); } }, l))),
    h('div', { class: 'card section' },
      h('div', { class: 'row2' }, field('Alış qiyməti (AZN)', buy),
        mode === 'find' ? field('İstədiyin marja %', margin) : field('Satış qiyməti (AZN)', priceIn)),
      field('Birmarket kateqoriyası', picker, 'Məhsulun növünü yaz və seç: komissiya özü yazılır'),
      h('div', { class: 'row2' }, field('Komissiya %', comm), field('Ödəniş üsulu', method)),
      pkgField(pkg),
      h('div', { class: 'small muted' }, mode === 'find' ? 'Marja hesaba köçən pula görə hesablanır, Paneldəki kimi.' : 'Qiyməti yaz: Birmarket nə tutur, hesaba nə köçür və sənə nə qalır.')),
    h('div', { class: 'section calc-out' }, out));
}

/* ---------- Stock (Anbar) ---------- */
const DAY = 86400000;
const daysSince = (iso) => Math.max(0, Math.floor((new Date(localISO()) - new Date(String(iso).slice(0, 10))) / DAY));
// sales of the last n days for a product (cancelled and returned ones left out)
const soldIn = (pid, n) => { const from = new Date(Date.now() - n * DAY).toISOString().slice(0, 10); return S.sales.filter((s) => s.product_id === pid && !VOID.includes(s.status) && s.date >= from).reduce((t, s) => t + s.qty, 0); };
const lastSale = (pid) => S.sales.filter((s) => s.product_id === pid && !VOID.includes(s.status)).reduce((m, s) => (s.date > m ? s.date : m), '');
// every move of goods in and out, newest first (made-to-order goods keep no stock, so they are left out)
function stockMoves() {
  const out = [];
  const shelf = S.products.filter((p) => !onOrder(p));
  const ids = new Set(shelf.map((p) => p.id));
  for (const p of shelf) {
    const logged = S.stockPurchases.filter((x) => x.product_id === p.id).reduce((t, x) => t + x.qty, 0);
    const first = (p.purchased_qty || 0) - logged;
    if (first > 0) out.push({ date: String(p.created_at || '').slice(0, 10), at: p.created_at, p, qty: first, kind: 'start', title: 'İlk mal', sub: money(p.purchase_price) + ' / əd.' });
  }
  for (const x of S.stockPurchases) {
    if (!ids.has(x.product_id)) continue;
    const p = productById(x.product_id);
    if (x.kind === 'count') out.push({ date: x.date, at: x.created_at, p, qty: x.qty, kind: 'count', title: 'Sayım düzəlişi', sub: x.note || (x.qty < 0 ? 'əskik çıxdı' : 'artıq çıxdı'), ref: x });
    else out.push({ date: x.date, at: x.created_at, p, qty: x.qty, kind: 'in', title: 'Mal gəldi', sub: money(x.unit_cost) + ' / əd. · ' + WLABEL[x.wallet || 'bank'], ref: x });
  }
  for (const s of S.sales) {
    if (!ids.has(s.product_id) || (VOID.includes(s.status) && !isAway(s))) continue;
    out.push({ date: s.date, at: s.created_at, p: productById(s.product_id), qty: -s.qty, kind: 'out', title: isAway(s) ? 'Geri qayıdır · Birmarket' : isDirect(s) ? 'Əldən satıldı' : 'Satıldı · Birmarket', sub: money(s.unit_price) + ' / əd. · ' + stLabel(s.status), ref: s });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.at || '').localeCompare(String(a.at || '')));
}
// what to buy next time: sold-out and running-low shelf goods
function buyList() {
  return S.products.filter((p) => !p.archived && !onOrder(p) && ['Bitib', 'Azalır'].includes(stockStatus(p).label)).map((p) => {
    const st = Math.max(0, stockOf(p)), s30 = soldIn(p.id, 30);
    const target = Math.max(p.min_stock != null ? p.min_stock + 1 : 1, s30);
    const qty = Math.max(1, target - st);
    return { p, st, s30, qty, cost: round2(qty * p.purchase_price) };
  }).sort((a, b) => b.s30 - a.s30 || a.p.name.localeCompare(b.p.name));
}
function viewStock() {
  const tab = S.stockTab || 'buy';
  const active = S.products.filter((p) => !p.archived);
  const inv = invTotals(active);
  const stat = (ic, cls, label, value, sub, onclick) => h(onclick ? 'button' : 'div', { class: 'card pd-stat stk-stat', onclick: onclick || null },
    h('span', { class: 'pd-ic ' + cls }, icon(ic)),
    h('div', { class: 'pd-stat-main' }, h('span', { class: 'pd-stat-l' }, label), h('b', { class: 'num' }, value), h('div', { class: 'pd-stat-sub' }, h('span', null, sub))));
  const kpis = h('div', { class: 'pd-kpis stk-kpis5' },
    stat('box', 'teal', 'Anbarda', intf(inv.st.units) + ' əd.', inv.st.n + ' məhsul', () => { S.stockTab = 'shelf'; render(); }),
    stat('wallet', 'teal', 'Alış dəyəri', money(inv.st.cost), 'anbardakı mal'),
    stat('trend', 'blue', 'Satış dəyəri', money(inv.st.sale), 'qazanc ≈ ' + money(round2(inv.st.sale - inv.st.cost))),
    stat('orders', 'violet', 'Sifarişlə', intf(inv.od.n) + ' məhsul', 'alış ' + money(inv.od.cost), () => { S.stockTab = 'order'; render(); }),
    stat('cash', 'amber', 'Ümumi dəyər', money(inv.all.cost), 'satışda ' + money(inv.all.sale)));
  // stock per category
  const cm = [...active.filter((p) => !onOrder(p)).reduce((m, p) => {
    const o = m.get(p.category) || { units: 0, cost: 0, sale: 0, n: 0 }; const u = onHand(p);
    if (u > 0) o.n++; o.units += u; o.cost += u * p.purchase_price; o.sale += u * p.sale_price; return m.set(p.category, o);
  }, new Map())].filter(([, o]) => o.units > 0).sort((a, b) => b[1].cost - a[1].cost);
  const ctot = cm.reduce((t, [, o]) => t + o.cost, 0) || 1, cmax = cm[0]?.[1].cost || 1;
  const CCOL = ['var(--primary)', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981', '#64748b'];
  const catCard = h('div', { class: 'card pd-card pd-cats' },
    h('div', { class: 'pd-h' }, h('span', null, icon('vlist'), 'Kateqoriyalar üzrə anbar')),
    cm.length ? h('div', null,
      h('div', { class: 'pd-cat pd-cat-h' }, h('span', null, 'Kateqoriya'), h('span'), h('span', null, 'Alış'), h('span', { class: 'pd-hide-s' }, 'Satış'), h('span', null, 'Pay')),
      cm.map(([k, o], i) => h('div', { class: 'pd-cat' },
        h('div', { class: 'pd-cat-n' }, h('i', { style: 'background:' + CCOL[i % CCOL.length] }), h('div', null, h('b', null, k), h('em', null, `${o.n} məhsul · ${intf(o.units)} əd.`))),
        h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${Math.max(2, o.cost / cmax * 100)}%;background:${CCOL[i % CCOL.length]}` })),
        h('b', { class: 'num' }, money(round2(o.cost))),
        h('span', { class: 'num pd-hide-s' }, money(round2(o.sale))),
        h('span', { class: 'num muted' }, Math.round(o.cost / ctot * 100) + '%')))) : h('div', { class: 'empty' }, 'Anbarda mal yoxdur.'));
  const outN = active.filter((p) => !onOrder(p) && stockOf(p) <= 0).length;
  const TABS = [['buy', 'Alış siyahısı' + ((S.shop || []).filter((x) => !x.done).length ? ' · ' + S.shop.filter((x) => !x.done).length : '')], ['shelf', 'Anbardakı mallar'], ['out', 'Bitənlər' + (outN ? ' · ' + outN : '')], ['order', 'Sifarişlə mallar'], ['cats', 'Kateqoriyalar'], ['moves', 'Hərəkətlər'], ['count', 'Sayım'], ['slow', 'Satılmayan']];
  const tabs = h('div', { class: 'chips stk-tabs2' }, TABS.map(([id, l]) => h('button', { class: 'chip' + (tab === id ? ' active' : ''), onclick: () => { S.stockTab = id; render(); } }, l)));
  requestAnimationFrame(() => { const b = tabs.querySelector('.active'); if (b) tabs.scrollLeft = b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2; });
  const body = tab === 'shelf' ? shelfCard() : tab === 'order' ? orderGoodsCard() : tab === 'out' ? soldOutCard() : tab === 'cats' ? catCard : tab === 'moves' ? stockMovesCard() : tab === 'count' ? stockCountCard() : tab === 'slow' ? slowCard() : shopCard();
  return h('div', { class: 'pd' },
    h('div', { class: 'pd-top' }, h('div', { class: 'pd-title' }, h('h1', null, 'Anbar'), h('div', { class: 'small muted' }, 'Əlindəki mal, alış siyahısı və hərəkətlər'))),
    kpis, tabs, body);
}
// shelf products that ran out or are running low
function soldOutCard() {
  const shelf = S.products.filter((p) => !p.archived && !onOrder(p));
  const out = shelf.filter((p) => stockOf(p) <= 0), low = shelf.filter((p) => stockOf(p) > 0 && stockStatus(p).label === 'Azalır');
  const inList = new Set((S.shop || []).filter((x) => !x.done).map((x) => x.product_id).filter(Boolean));
  const can = canEdit();
  const addShop = async (p) => {
    try { await run(async () => { const { data, error } = await sb.from('shopping_list').insert({ product_id: p.id, name: p.name, qty: 1, price: p.purchase_price }).select().single(); if (error) throw error; S.shop.push(normShop(data)); }, 'Alış siyahısına əlavə edildi'); render(); } catch {}
  };
  const row = (p) => {
    const ls = lastSale(p.id);
    return h('div', { class: 'stk-row' },
      productAvatar(p),
      h('button', { class: 'item-main shop-main', onclick: () => openProductDetail(p) }, h('div', { class: 'item-title' }, p.name),
        h('div', { class: 'item-sub' }, [p.category, stockOf(p) > 0 ? `qalıb ${stockOf(p)} əd.` : stockOf(p) < 0 ? `stok ${stockOf(p)} — sayımı yoxla` : null, `30 gündə ${soldIn(p.id, 30)} satılıb`, ls ? 'son satış ' + fmtDate(ls) : null].filter(Boolean).join(' · '))),
      can ? h('div', { style: 'display:flex;gap:6px;flex:none' },
        inList.has(p.id) ? h('span', { class: 'pill info' }, 'Siyahıda') : h('button', { class: 'btn sm', onclick: () => addShop(p) }, '+ Siyahıya'),
        h('button', { class: 'btn sm primary', onclick: () => openRestock(p) }, 'Gəldi')) : null);
  };
  const sec = (t, sub, list) => h('div', { class: 'card section' },
    h('div', { class: 'section-title', style: 'margin-bottom:2px' }, t), h('div', { class: 'small muted', style: 'margin-bottom:6px' }, sub),
    h('div', { class: 'stk-list' }, list.map(row)));
  if (!out.length && !low.length) return h('div', { class: 'card empty' }, 'Bitən və azalan mal yoxdur 👍');
  return h('div', null,
    out.length ? sec(`Bitib · ${out.length}`, 'Anbarda qalmayıb. Yenə alacaqsansa siyahıya at, gələndə "Gəldi" bas.', out) : null,
    low.length ? sec(`Azalır · ${low.length}`, 'Minimum stokdan azdır.', low) : null);
}
// products bought from the wholesaler only when an order comes in
function orderGoodsCard() {
  const list = S.products.filter((p) => !p.archived && onOrder(p)).map((p) => {
    const sold = S.sales.filter((x) => x.product_id === p.id && !VOID.includes(x.status));
    return { p, n: sold.reduce((t, x) => t + x.qty, 0), last: sold.map((x) => x.date).sort().pop() };
  }).sort((a, b) => b.p.purchase_price - a.p.purchase_price);
  const inv = invTotals(list.map((x) => x.p)).od;
  return h('div', { class: 'card section' },
    h('div', { class: 'stk-head' }, h('div', null, h('div', { class: 'section-title', style: 'margin:0' }, 'Sifarişlə mallar'),
      h('div', { class: 'small muted' }, `${list.length} məhsul · alış ${money(inv.cost)} · satış ${money(inv.sale)}`))),
    h('div', { class: 'small muted', style: 'margin:4px 0 6px' }, 'Əldə saxlamırsan: sifariş gələndə topdandan alırsan. Alış pulu satışı qeyd edəndə kassadan çıxılır.'),
    list.length ? h('div', { class: 'stk-list' }, list.map((x) => {
      const prof = round2(x.p.sale_price - x.p.purchase_price);
      return h('button', { class: 'stk-row', onclick: () => openProductDetail(x.p) },
        productAvatar(x.p),
        h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, x.p.name),
          h('div', { class: 'item-sub' }, `alış ${money(x.p.purchase_price)} · satış ${money(x.p.sale_price)}` + (x.n ? ` · ${x.n} dəfə satılıb` : ' · hələ satılmayıb') + (x.last ? ' · son ' + fmtDate(x.last) : ''))),
        h('div', { class: 'stk-right' }, h('b', { class: 'num' }, money(x.p.sale_price)), h('span', { class: 'small num', style: 'color:' + (prof >= 0 ? 'var(--ok)' : 'var(--bad)') }, (prof >= 0 ? '+' : '') + money(prof) + ' fərq')));
    })) : h('div', { class: 'empty' }, 'Sifarişlə satılan məhsul yoxdur. Məhsul formunda "Sifarişlə gətirirəm" seçə bilərsən.'));
}
// every shelf product that has stock, the most money tied up first
function shelfCard() {
  const list = S.products.filter((p) => !p.archived && !onOrder(p) && stockOf(p) > 0).map((p) => ({ p, st: stockOf(p), cost: round2(stockOf(p) * p.purchase_price), sale: round2(stockOf(p) * p.sale_price) }))
    .sort((a, b) => b.cost - a.cost);
  const tot = list.reduce((t, x) => t + x.cost, 0);
  return h('div', { class: 'card section' },
    h('div', { class: 'stk-head' }, h('div', null, h('div', { class: 'section-title', style: 'margin:0' }, 'Anbardakı mallar'), h('div', { class: 'small muted' }, `${list.length} məhsul · alış ${money(round2(tot))}`))),
    list.length ? h('div', { class: 'stk-list', style: 'margin-top:8px' }, list.map((x) => h('button', { class: 'stk-row', onclick: () => openProductDetail(x.p) },
      productAvatar(x.p),
      h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, x.p.name), h('div', { class: 'item-sub' }, `${x.p.category} · ${x.st} əd. × ${money(x.p.purchase_price)}`)),
      h('div', { class: 'stk-right' }, h('b', { class: 'num' }, money(x.cost)), h('span', { class: 'small muted num' }, 'satışda ' + money(x.sale)))))) : h('div', { class: 'empty' }, 'Anbarda mal yoxdur.'));
}
/* the owner's own shopping list for the wholesale market */
function shopCard() {
  const items = S.shop || [];
  const open = items.filter((x) => !x.done), done = items.filter((x) => x.done);
  const est = round2(open.reduce((t, x) => t + (x.price || 0) * x.qty, 0));
  const can = canEdit();
  const inList = new Set(open.map((x) => x.product_id).filter(Boolean));
  const sugg = buyList().filter((x) => !inList.has(x.p.id));
  const copy = async () => {
    const txt = 'Alış siyahısı · ' + fmtDate(localISO()) + '\n' + open.map((x, i) => `${i + 1}. ${x.name} — ${x.qty} əd.` + (x.note ? ` (${x.note})` : '')).join('\n') + (est ? `\nTəxmini: ${money(est)}` : '');
    try { await navigator.clipboard.writeText(txt); toast('Siyahı kopyalandı'); } catch { toast('Kopyalamaq olmadı'); }
  };
  const addSugg = async (x) => {
    try { await run(async () => { const { data, error } = await sb.from('shopping_list').insert({ product_id: x.p.id, name: x.p.name, qty: x.qty, price: x.p.purchase_price }).select().single(); if (error) throw error; S.shop.push(normShop(data)); }, 'Siyahıya əlavə edildi'); render(); } catch {}
  };
  const row = (x) => {
    const p = x.product_id ? productById(x.product_id) : null;
    return h('div', { class: 'stk-row shop-row' + (x.done ? ' done' : '') },
      can ? h('button', { class: 'shop-check' + (x.done ? ' on' : ''), 'aria-label': x.done ? 'Alınmayıb kimi qeyd et' : 'Aldım', onclick: () => x.done ? undoShop(x) : openShopDone(x) }, x.done ? '✓' : '') : null,
      p ? productAvatar(p) : h('div', { class: 'avatar' }, initials(x.name)),
      h('button', { class: 'item-main shop-main', onclick: () => can && !x.done ? openShopForm(x) : p ? openProductDetail(p) : null },
        h('div', { class: 'item-title' }, x.name),
        h('div', { class: 'item-sub' }, [x.qty + ' əd.', x.price != null ? '~' + money(x.price) + ' / əd.' : null, x.note, x.done && x.bought_at ? 'alındı ' + fmtDate(x.bought_at) : null, !p ? 'yeni mal' : null].filter(Boolean).join(' · '))),
      x.price != null ? h('b', { class: 'num shop-sum' }, money(round2(x.price * x.qty))) : null);
  };
  const clearDone = async () => {
    try { await run(async () => { const { error } = await sb.from('shopping_list').delete().in('id', done.map((x) => x.id)); if (error) throw error; S.shop = S.shop.filter((x) => !x.done); }, 'Alınanlar silindi'); render(); } catch {}
  };
  return h('div', null,
    h('div', { class: 'card section' },
      h('div', { class: 'stk-head' },
        h('div', null, h('div', { class: 'section-title', style: 'margin:0' }, 'Alış siyahısı'), h('div', { class: 'small muted' }, open.length ? `${open.length} mal · təxminən ${money(est)}` : 'Siyahı boşdur')),
        h('div', { style: 'display:flex;gap:8px' }, open.length ? h('button', { class: 'btn sm', onclick: copy }, 'Kopyala') : null, can ? h('button', { class: 'btn primary sm', onclick: () => openShopForm() }, icon('plus'), 'Əlavə et') : null)),
      open.length ? h('div', { class: 'stk-list', style: 'margin-top:8px' }, open.map(row))
        : h('div', { class: 'empty' }, can ? 'Bazara gedəndə nə alacağını bura yaz. Aşağıdakı təkliflərdən də əlavə edə bilərsən.' : 'Siyahı boşdur.'),
      done.length ? h('details', { class: 'shop-done' }, h('summary', null, `Alınanlar (${done.length})`, can ? h('button', { class: 'link small', onclick: (e) => { e.preventDefault(); clearDone(); } }, 'Təmizlə') : null),
        h('div', { class: 'stk-list' }, done.map(row))) : null),
    can && sugg.length ? h('div', { class: 'card section' },
      h('div', { class: 'section-title', style: 'margin-bottom:2px' }, 'Təkliflər'),
      h('div', { class: 'small muted', style: 'margin-bottom:6px' }, 'Bitən və azalan mallar. Yalnız almaq istədiyini siyahıya at.'),
      h('div', { class: 'stk-list' }, (S.suggAll ? sugg : sugg.slice(0, 5)).map((x) => h('div', { class: 'stk-row' },
        productAvatar(x.p),
        h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, x.p.name), h('div', { class: 'item-sub' }, (x.st ? `qalıb ${x.st} əd.` : 'bitib') + ` · 30 gündə ${x.s30} satılıb`)),
        h('button', { class: 'btn sm', onclick: () => addSugg(x) }, '+ Siyahıya')))),
      sugg.length > 5 ? h('button', { class: 'btn block sm', style: 'margin-top:8px', onclick: () => { S.suggAll = !S.suggAll; render(); } }, S.suggAll ? 'Daha az göstər' : `Hamısını göstər (${sugg.length})`) : null) : null);
}
const normShop = (x) => ({ ...x, price: x.price == null ? null : Number(x.price) });
function openShopForm(x) {
  const prods = S.products.filter((p) => !p.archived);
  const dl = h('datalist', { id: 'shop-prods' }, prods.map((p) => h('option', { value: p.name })));
  const name = h('input', { class: 'input', list: 'shop-prods', maxlength: '120', placeholder: 'Məhsul seç və ya yeni mal yaz', value: x?.name || '' });
  const qty = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', value: x?.qty || 1 });
  const price = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: x?.price != null ? String(x.price).replace('.', ',') : '' });
  const note = h('input', { class: 'input', maxlength: '200', placeholder: 'Məs. hansı dükan, rəng, ölçü', value: x?.note || '' });
  const hint = h('div', { class: 'small muted', style: 'margin:-6px 0 12px' });
  const match = () => prods.find((p) => p.name.toLocaleLowerCase('az') === name.value.trim().toLocaleLowerCase('az'));
  const upd = () => { const p = match(); hint.textContent = p ? `Tətbiqdəki məhsul · qalıq ${onOrder(p) ? 'sifarişlə' : stockOf(p) + ' əd.'} · son alış ${money(p.purchase_price)}` : name.value.trim() ? 'Yeni mal — aldıqdan sonra məhsul kimi əlavə etmək olar' : ''; };
  name.addEventListener('input', () => { const p = match(); if (p && !price.value) price.value = String(p.purchase_price).replace('.', ','); upd(); });
  upd();
  let close;
  const save = async (e) => {
    const nm = name.value.trim(); if (!nm) return toast('Malın adını yaz');
    const p = match();
    const row = { name: p ? p.name : nm, product_id: p ? p.id : null, qty: Math.max(1, parseInt(qty.value, 10) || 1), price: num(price.value) ?? null, note: note.value.trim() || null };
    e.target.disabled = true;
    try {
      await run(async () => {
        if (x) { const { error } = await sb.from('shopping_list').update(row).eq('id', x.id); if (error) throw error; Object.assign(x, row); }
        else { const { data, error } = await sb.from('shopping_list').insert(row).select().single(); if (error) throw error; S.shop.push(normShop(data)); }
      }, x ? 'Yadda saxlandı' : 'Siyahıya əlavə edildi');
      close(); render();
    } catch { e.target.disabled = false; }
  };
  close = openSheet(x ? 'Siyahıdakı mal' : 'Siyahıya əlavə et', h('div', null, dl,
    field('Mal', name), hint,
    h('div', { class: 'row2' }, field('Neçə ədəd', qty), field('Təxmini qiymət, 1 əd.', price)),
    field('Qeyd', note),
    h('button', { class: 'btn primary block', style: 'margin-bottom:10px', onclick: save }, x ? 'Yadda saxla' : 'Əlavə et'),
    x ? h('button', { class: 'btn danger block', onclick: async () => {
      try { await run(async () => { const { error } = await sb.from('shopping_list').delete().eq('id', x.id); if (error) throw error; S.shop = S.shop.filter((y) => y.id !== x.id); }, 'Siyahıdan silindi'); close(); render(); } catch {}
    } }, 'Siyahıdan sil') : null));
}
// bought at the market: record the real price; goods already in the app go to stock and the money leaves the cash book
function openShopDone(x) {
  const p = x.product_id ? productById(x.product_id) : null;
  const qty = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '1', value: x.qty });
  const cost = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0,00', value: x.price != null ? String(x.price).replace('.', ',') : (p ? String(p.purchase_price).replace('.', ',') : '') });
  const wallet = walletSelect();
  const date = h('input', { class: 'input', type: 'date', value: localISO() });
  const shelf = p && !onOrder(p);
  const upd = h('input', { type: 'checkbox', checked: true, id: 'shopupd' });
  const mk = h('input', { type: 'checkbox', checked: true, id: 'shopnew' });
  let close;
  const save = async (e) => {
    const n = Math.max(1, parseInt(qty.value, 10) || 1), c = num(cost.value);
    if (shelf && c == null) return toast('Qiyməti yaz');
    e.target.disabled = true;
    try {
      await run(async () => {
        if (shelf) {
          const { data: sp, error } = await sb.from('stock_purchases').insert({ product_id: p.id, qty: n, unit_cost: c, date: date.value || localISO(), wallet: wallet.value }).select().single(); if (error) throw error;
          S.stockPurchases.unshift({ ...sp, unit_cost: Number(sp.unit_cost) || 0 }); p.purchased_qty += n;
          if (upd.checked && c !== p.purchase_price) { const r = await sb.from('products').update({ purchase_price: c }).eq('id', p.id); if (r.error) throw r.error; p.purchase_price = c; }
        }
        localStorage.setItem('lastWallet', wallet.value);
        const patch = { done: true, bought_at: date.value || localISO(), qty: n, price: c ?? x.price };
        const { error } = await sb.from('shopping_list').update(patch).eq('id', x.id); if (error) throw error; Object.assign(x, patch);
      }, shelf ? `+${n} əd. anbara əlavə edildi` : 'Alındı kimi qeyd edildi');
      close(); render();
      if (!p && mk.checked) openProductForm(null, { name: x.name, purchase_price: c ?? '', purchased_qty: n });
    } catch { e.target.disabled = false; }
  };
  close = openSheet('Aldım', h('div', null,
    h('div', { class: 'selected-product' }, p ? productAvatar(p) : h('div', { class: 'avatar' }, initials(x.name)), h('div', null, h('div', { style: 'font-weight:700' }, x.name), h('div', { class: 'small muted' }, p ? (onOrder(p) ? 'Sifarişlə satılan məhsul' : 'İndiki qalıq: ' + stockOf(p) + ' əd.') : 'Tətbiqdə hələ yoxdur'))),
    h('div', { class: 'row2' }, field('Neçə ədəd aldım', qty), field('Real qiymət, 1 əd.', cost)),
    shelf || !p ? h('div', { class: 'row2' }, field('Hansı puldan', wallet), field('Tarix', date)) : null,
    shelf ? h('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center;margin-bottom:14px' }, upd, 'Məhsulun alış qiymətini bu qiymətlə yenilə') : null,
    !p ? h('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center;margin-bottom:14px' }, mk, 'Tətbiqə yeni məhsul kimi əlavə et (alış pulu kassadan çıxılacaq)') : null,
    p && !shelf ? h('div', { class: 'note info' }, 'Bu məhsul sifarişlə satılır: alış pulu satışı qeyd edəndə kassadan çıxılır.') : null,
    shelf ? h('div', { class: 'small muted', style: 'margin-bottom:12px' }, 'Stok artacaq və pul seçdiyin yerdən kassadan çıxılacaq.') : null,
    h('button', { class: 'btn primary block', onclick: save }, 'Təsdiqlə')));
}
async function undoShop(x) {
  try { await run(async () => { const { error } = await sb.from('shopping_list').update({ done: false, bought_at: null }).eq('id', x.id); if (error) throw error; x.done = false; x.bought_at = null; }, 'Yenidən siyahıda — anbar və kassa qeydi qalır, lazımdırsa Hərəkətlərdən düzəlt'); render(); } catch {}
}
function stockMovesCard() {
  const shelf = S.products.filter((p) => !onOrder(p)).sort((a, b) => a.name.localeCompare(b.name));
  const pf = S.stockMovePid || '';
  const all = stockMoves().filter((m) => !pf || m.p?.id === pf);
  const lim = S.stockMovesAll ? all : all.slice(0, 50);
  const sel = select([['', 'Bütün məhsullar'], ...shelf.map((p) => [p.id, p.name])], pf, { class: 'input', onchange: (e) => { S.stockMovePid = e.target.value; render(); } });
  const groups = [...lim.reduce((m, x) => { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); return m; }, new Map())];
  const ins = all.filter((x) => x.qty > 0).reduce((t, x) => t + x.qty, 0), outs = -all.filter((x) => x.qty < 0).reduce((t, x) => t + x.qty, 0);
  const open = (x) => x.kind === 'out' ? (isDirect(x.ref) ? openDirectDetail(x.ref) : openSaleDetail(x.ref)) : x.p ? openProductDetail(x.p) : null;
  return h('div', { class: 'card section' },
    sel,
    h('div', { class: 'stk-sum small muted' }, `Gəlib: +${intf(ins)} əd. · Gedib: −${intf(outs)} əd.` + (pf ? ` · İndi: ${stockOf(productById(pf))} əd.` : '')),
    all.length ? h('div', null, groups.map(([d, rows]) => h('div', { class: 'cash-day' },
      h('div', { class: 'cash-dh' }, dayLabel(d)),
      rows.map((x) => h('button', { class: 'cash-row', onclick: () => open(x) },
        h('span', { class: 'cash-dot ' + ({ start: 'info', in: 'ok', out: 'bad', count: 'warn' }[x.kind]) }),
        h('div', { class: 'item-main' }, h('div', { class: 'cash-row-t' }, pf ? x.title : (x.p?.name || 'məhsul')), h('div', { class: 'item-sub' }, (pf ? '' : x.title + ' · ') + x.sub)),
        h('b', { class: 'num cash-amt ' + (x.qty > 0 ? 'pos' : 'neg') }, (x.qty > 0 ? '+' : '−') + Math.abs(x.qty) + ' əd.')))))) : h('div', { class: 'empty' }, 'Hərəkət yoxdur'),
    all.length > lim.length ? h('button', { class: 'btn block', style: 'margin-top:10px', onclick: () => { S.stockMovesAll = true; render(); } }, `Hamısını göstər (${all.length})`) : null);
}
function stockCountCard() {
  const shelf = S.products.filter((p) => !p.archived && !onOrder(p) && stockOf(p) !== 0).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  if (!canEdit()) return h('div', { class: 'card section small muted' }, 'Sayımı yalnız redaktə icazəsi olan edə bilər.');
  const real = new Map();
  const info = h('div', { class: 'small muted' });
  const note = h('input', { class: 'input', maxlength: '80', placeholder: 'Qeyd, məs. 1 ədəd xarab olub' });
  const btn = h('button', { class: 'btn primary block', disabled: true }, 'Sayımı təsdiqlə');
  const diffs = () => shelf.map((p) => [p, (real.has(p.id) ? real.get(p.id) : Math.max(0, stockOf(p))) - stockOf(p)]).filter(([, d]) => d !== 0);
  const refresh = () => {
    const ds = diffs(); btn.disabled = !ds.length;
    const lost = round2(ds.reduce((t, [p, d]) => t + d * p.purchase_price, 0));
    info.textContent = ds.length ? `${ds.length} məhsulda fərq var · dəyəri ${lost >= 0 ? '+' : '−'}${money(Math.abs(lost))}` : 'Real sayları yaz. Fərq olan məhsullar rənglənəcək.';
  };
  const rows = shelf.map((p) => {
    const sys = stockOf(p);
    const input = h('input', { class: 'input stk-in num', type: 'number', inputmode: 'numeric', min: '0', value: String(Math.max(0, sys)), 'aria-label': 'Real say: ' + p.name });
    const diff = h('span', { class: 'stk-diff num' });
    const row = h('div', { class: 'stk-row stk-crow' }, h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, p.name), h('div', { class: 'item-sub' }, p.category + ' · tətbiqdə ' + sys + ' əd.')), diff, input);
    input.addEventListener('input', () => {
      const v = Math.max(0, parseInt(input.value, 10) || 0); real.set(p.id, v);
      const d = v - sys; diff.textContent = d ? (d > 0 ? '+' : '−') + Math.abs(d) : ''; diff.className = 'stk-diff num ' + (d > 0 ? 'pos' : d < 0 ? 'neg' : '');
      row.classList.toggle('changed', d !== 0); refresh();
    });
    return row;
  });
  btn.onclick = async () => {
    const ds = diffs(); if (!ds.length) return;
    btn.disabled = true;
    try {
      await run(async () => {
        const { data, error } = await sb.from('stock_purchases').insert(ds.map(([p, d]) => ({ product_id: p.id, qty: d, unit_cost: 0, kind: 'count', note: note.value.trim() || null, date: localISO(), wallet: 'bank' }))).select(); if (error) throw error;
        for (const sp of data) S.stockPurchases.unshift({ ...sp, unit_cost: Number(sp.unit_cost) || 0 });
        for (const [p, d] of ds) p.purchased_qty = (p.purchased_qty || 0) + d;
      }, `Sayım yadda saxlandı · ${ds.length} məhsul düzəldildi`);
      S.stockTab = 'moves'; render();
    } catch { btn.disabled = false; }
  };
  refresh();
  return h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Sayım (inventarizasiya)'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 10px' }, 'Əlindəki malı say və real rəqəmi yaz. Təsdiqləyəndə stok düzəlir, kassaya toxunulmur.'),
    h('div', { class: 'stk-list' }, rows),
    field('Qeyd', note), info, h('div', { style: 'height:10px' }), btn);
}
function slowCard() {
  const lim = S.slowDays || 30;
  const shelf = S.products.filter((p) => !p.archived && !onOrder(p) && stockOf(p) > 0).map((p) => {
    const ls = lastSale(p.id), since = daysSince(ls || p.created_at);
    return { p, ls, since, st: stockOf(p), val: round2(stockOf(p) * p.purchase_price) };
  });
  const list = shelf.filter((x) => x.since >= lim).sort((a, b) => b.since - a.since || b.val - a.val);
  const tied = round2(list.reduce((t, x) => t + x.val, 0));
  return h('div', { class: 'card section' },
    h('div', { class: 'stk-head' }, h('div', null, h('div', { class: 'section-title', style: 'margin:0' }, 'Satılmayan mallar'), h('div', { class: 'small muted' }, list.length ? `${list.length} məhsul · ${money(tied)} pul yatıb` : 'Hamısı bu müddətdə satılıb və ya yenidir')),
      h('div', { class: 'chips', style: 'margin:0' }, [14, 30, 60].map((d) => h('button', { class: 'chip' + (lim === d ? ' active' : ''), onclick: () => { S.slowDays = d; render(); } }, d + ' gün')))),
    list.length ? h('div', { class: 'stk-list', style: 'margin-top:8px' }, list.map((x) => h('button', { class: 'stk-row', onclick: () => openProductDetail(x.p) },
      productAvatar(x.p),
      h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, x.p.name), h('div', { class: 'item-sub' }, (x.ls ? 'son satış ' + fmtDate(x.ls) : 'heç satılmayıb') + ` · ${x.st} əd.`)),
      h('div', { class: 'stk-right' }, h('b', { class: 'num', style: 'color:var(--warn)' }, x.since + ' gün'), h('span', { class: 'small muted num' }, money(x.val)))))) :
      h('div', { class: 'empty' }, `${lim} gündən çox satılmayan mal yoxdur`),
    list.length ? h('div', { class: 'note info', style: 'margin-top:10px' }, 'Məsləhət: qiyməti bir az endir, reklam et və ya dəst kimi sat. Kalkulyatorla minimum qiyməti yoxla.') : null);
}

/* ---------- More / Settings ---------- */
function viewMore() {
  const today = localISO(), ym = today.slice(0, 7);
  const expMonth = S.expenses.filter((e) => e.date.slice(0, 7) === ym);
  const expSum = round2(expMonth.reduce((t, e) => t + Number(e.amount), 0));
  const mr = periodRange('month'); const mc = summarize(mr);
  const row = (id, l, ic, sub, onclick, right) => h('button', { class: 'more-row', onclick: onclick || (() => go(id)) },
    h('div', { class: 'avatar' }, icon(ic)),
    h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, l), h('div', { class: 'item-sub' }, sub)),
    right || null, h('span', { class: 'more-chev' }, icon('chev')));
  const group = (title, rows) => h('div', { class: 'more-group section' }, h('div', { class: 'more-group-h' }, title), h('div', { class: 'card more-card' }, rows));
  const name = (S.settings && S.settings.store_name) || 'EloriaStore';
  const role = isOwner() ? 'Sahib' : ROLE_LABEL[S.role];
  return h('div', null, topbar('Daha çox'),
    h('div', { class: 'card more-profile' },
      h('div', { class: 'more-logo' }, logoMark()),
      h('div', { class: 'item-main' }, h('div', { class: 'more-name' }, name), h('div', { class: 'item-sub more-mail' }, S.user.email)),
      h('span', { class: 'pill ' + (isOwner() ? 'ok' : 'info') }, role)),
    group('Alətlər', [
      row('cash', 'Kassa', 'cash', 'Bank hesabı və nağd pul', null, h('b', { class: 'num more-val' }, money(balances().total))),
      row('stock', 'Anbar', 'stock', (() => { const n = (S.shop || []).filter((x) => !x.done).length; return n ? `Alış siyahısında ${n} mal` : 'Mal dəyəri, alış siyahısı, sayım'; })(), null, h('b', { class: 'num more-val' }, money(invTotals().st.cost))),
      row('expenses', 'Xərclər', 'wallet', expMonth.length ? `Bu ay ${expMonth.length} xərc` : 'Bu ay xərc yoxdur', null, h('b', { class: 'num more-val' }, money(expSum))),
      row('report', 'Hesabat', 'doc', 'Gəliş, çıxış, mənfəət', null, h('b', { class: 'num more-val', style: 'color:' + (mc.net >= 0 ? 'var(--ok)' : 'var(--bad)') }, money(mc.net))),
      row('calc', 'Qiymət kalkulyatoru', 'calc', 'Hansı qiymətə satım? Nə qazanaram?')]),
    isOwner() ? group('İdarəetmə', [row('settings', 'Ayarlar', 'gear', 'İstifadəçilər, tariflər, nüsxələr')]) : null,
    h('div', { class: 'more-group section' }, h('div', { class: 'more-group-h' }, 'Görünüş'), themeCard(true)),
    h('div', { class: 'section more-foot' },
      h('button', { class: 'btn danger block keep', onclick: async () => { await sb.auth.signOut({ scope: 'local' }); } }, 'Hesabdan çıx'),
      h('div', { class: 'small muted' }, 'EloriaStore · Birmarket satıcı uçotu')));
}
async function adminCall(body) {
  const { data, error } = await sb.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  if (data && data.error) throw new Error(data.error);
  return data;
}
async function loadMembers() {
  const { data, error } = await sb.from('members').select('*').eq('store_id', S.user.id).order('created_at');
  if (error) throw error;
  S.members = data; return data;
}
function membersCard() {
  const box = h('div', null, h('div', { class: 'small muted' }, 'Yüklənir…'));
  const draw = () => {
    const list = S.members || [];
    box.replaceChildren(
      list.length ? h('div', { class: 'list', style: 'margin-bottom:12px' }, list.map((m) => h('button', { class: 'item', onclick: () => openMemberSheet(m) },
        h('div', { class: 'avatar' }, initials(personName(m.user_id) || m.email)),
        h('div', { class: 'item-main' }, h('div', { class: 'item-title' }, personName(m.user_id) || m.email), h('div', { class: 'item-sub' }, (personName(m.user_id) ? m.email + ' · ' : '') + ROLE_LABEL[m.role])),
        h('span', { class: 'pill ' + (m.role === 'editor' ? 'ok' : 'info') }, m.role === 'editor' ? 'Redaktə' : 'Baxış'))))
        : h('div', { class: 'small muted', style: 'margin-bottom:12px' }, 'Hələ heç kimə hesab açmamısan.'),
      h('button', { class: 'btn primary block', onclick: () => openMemberSheet() }, icon('plus'), 'Hesab aç'));
  };
  const myName = h('input', { class: 'input', maxlength: '40', placeholder: 'Məs. Rəvan', value: personName(S.user.id) });
  const myRow = h('div', { style: 'display:flex;gap:8px;margin-bottom:14px' }, myName,
    h('button', { class: 'btn', onclick: async (e) => { e.currentTarget.disabled = true; try { await run(() => savePersonName(S.user.id, myName.value), 'Ad yadda saxlandı'); } catch {} e.currentTarget.disabled = false; } }, 'Saxla'));
  (S.members ? Promise.resolve() : loadMembers()).then(draw).catch((e) => box.replaceChildren(h('div', { class: 'note warn' }, errText(e))));
  if (S.members) draw();
  return h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'İstifadəçilər'),
    h('div', { class: 'small muted', style: 'margin-bottom:12px' }, 'Hesab açdığın adam sənin mağazanı görür. “Baxış” icazəsində heç nəyi dəyişə bilməz; “Redaktə” versən, satış, məhsul və xərc əlavə edib dəyişə bilər. Ayarlar yalnız sənə görünür. Başqa heç kim özü hesab aça bilməz.'),
    field('Sənin adın', myRow, 'Dəyişikliklər tarixçəsində bu ad görünür'),
    box);
}
function openMemberSheet(m) {
  const nameIn = h('input', { class: 'input', maxlength: '40', placeholder: 'Məs. Amin', value: m ? personName(m.user_id) : '' });
  const email = h('input', { class: 'input', type: 'email', autocomplete: 'off', placeholder: 'dostun@gmail.com', value: m ? m.email : '' });
  if (m) email.disabled = true;
  const pass = h('input', { class: 'input', type: 'text', autocomplete: 'new-password', placeholder: m ? 'Yeni parol (dəyişmək istəsən)' : 'Ən azı 6 simvol' });
  let role = m ? m.role : 'viewer';
  const roleRow = h('div', { class: 'status-grid' });
  const drawRole = () => roleRow.replaceChildren(...[['viewer', 'Yalnız baxış'], ['editor', 'Redaktə edə bilər']].map(([id, l]) =>
    h('button', { class: 'chip' + (role === id ? ' active' : ''), type: 'button', onclick: () => { role = id; drawRole(); } }, l)));
  drawRole();
  let close;
  const busy = async (btn, fn, ok) => { btn.disabled = true; try { await fn(); toast(ok); close(); await loadMembers(); render(); } catch (e) { toast(errText(e)); btn.disabled = false; } };
  close = openSheet(m ? 'Hesab' : 'Hesab aç', h('div', null,
    field('Ad', nameIn, 'Tarixçədə bu adla görünəcək'),
    field('Email (gmail)', email),
    field(m ? 'Parolu dəyiş' : 'Parol', pass, m ? 'Boş saxlasan parol dəyişmir' : 'Bu parolu dostuna özün de'),
    field('İcazə', roleRow),
    h('button', { class: 'btn primary block', style: 'margin-bottom:10px', onclick: (e) => busy(e.currentTarget, async () => {
      if (!m) {
        if (!email.value.trim()) throw new Error('Emaili yaz');
        if (pass.value.length < 6) throw new Error('Parol ən azı 6 simvol olmalıdır');
        const res = await adminCall({ action: 'create', email: email.value.trim(), password: pass.value, role });
        const uid = res?.user_id || res?.user?.id || (await loadMembers()).find((x) => x.email === email.value.trim().toLowerCase())?.user_id;
        if (uid && nameIn.value.trim()) await savePersonName(uid, nameIn.value);
      } else {
        if (nameIn.value.trim() !== personName(m.user_id)) await savePersonName(m.user_id, nameIn.value);
        if (role !== m.role) await adminCall({ action: 'role', user_id: m.user_id, role });
        if (pass.value) { if (pass.value.length < 6) throw new Error('Parol ən azı 6 simvol olmalıdır'); await adminCall({ action: 'password', user_id: m.user_id, password: pass.value }); }
      }
    }, m ? 'Yadda saxlandı' : 'Hesab açıldı') }, m ? 'Yadda saxla' : 'Hesab aç'),
    m ? h('button', { class: 'btn danger block', onclick: () => { close(); confirmSheet('Girişi bağla?', `${m.email} artıq daxil ola bilməyəcək. Sənin məlumatlarına heç nə olmur.`, 'Bağla', async () => {
      try { await adminCall({ action: 'remove', user_id: m.user_id }); toast('Giriş bağlandı'); await loadMembers(); render(); } catch (e) { toast(errText(e)); }
    }); } }, 'Girişi bağla') : null
  ));
}
const fmtDT = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const ACT = { insert: ['Əlavə etdi', 'ok'], update: ['Dəyişdi', 'info'], delete: ['Sildi', 'bad'], restore: ['Bərpa', 'warn'] };
const TBL = { sales: 'Satış', products: 'Məhsul', expenses: 'Xərc', stock_purchases: 'Stok', cash_moves: 'Kassa', backups: 'Ehtiyat' };
// names the owner gave to people (settings.people: user id -> name)
const myName = () => personName(S.user.id) || 'Mən';
const personName = (id) => (S.settings?.people || {})[id] || '';
async function savePersonName(id, name) {
  const people = { ...(S.settings?.people || {}) };
  name = (name || '').trim().slice(0, 40);
  if (name) people[id] = name; else delete people[id];
  const { data, error } = await sb.from('settings').update({ people }).eq('user_id', S.settings.user_id).select().single();
  if (error) throw error; S.settings = data;
}
function actorName(id) {
  if (!id) return 'Sistem';
  const n = personName(id), me = id === S.user.id;
  if (n) return me ? n + ' (sən)' : n;
  if (me) return 'Sən';
  const m = (S.members || []).find((x) => x.user_id === id);
  return m ? m.email : 'Silinmiş hesab';
}
function activityRow(a) {
  const [verb, cls] = ACT[a.action] || [a.action, 'info'];
  return h('div', { class: 'act-row' },
    h('div', { class: 'act-top' }, h('span', { class: 'pill ' + cls }, (TBL[a.tbl] || a.tbl) + ' · ' + verb), h('span', { class: 'small muted num' }, fmtDT(a.at))),
    h('div', { class: 'act-sum' }, a.summary.replace(/(\d)\.(\d)/g, '$1,$2').replaceAll('Çatdırıldı', 'Təslim edildi').replaceAll('Yolda', 'Kuryerdə')),
    h('div', { class: 'small muted' }, actorName(a.actor)));
}
async function loadActivity(limit) {
  if (!S.members) await loadMembers();
  const { data, error } = await sb.from('activity').select('*').order('at', { ascending: false }).limit(limit);
  if (error) throw error; return data;
}
function activityCard() {
  const box = h('div', null, h('div', { class: 'small muted' }, 'Yüklənir…'));
  loadActivity(8).then((rows) => box.replaceChildren(...[
    rows.length ? h('div', { class: 'act-list' }, rows.map(activityRow)) : h('div', { class: 'small muted' }, 'Hələ heç bir dəyişiklik yoxdur. Bundan sonra kim nə əlavə edir, dəyişir və ya silir, burada görünəcək.'),
    rows.length >= 8 ? h('button', { class: 'btn block', style: 'margin-top:10px', onclick: openActivitySheet }, 'Hamısına bax') : null
  ].filter(Boolean))).catch((e) => box.replaceChildren(h('div', { class: 'note warn' }, errText(e))));
  return h('div', { class: 'card section' }, h('div', { class: 'section-title' }, 'Fəaliyyət tarixçəsi'),
    h('div', { class: 'small muted', style: 'margin-bottom:10px' }, 'Kim nə vaxt nəyi əlavə edib, dəyişib və ya silib.'), box);
}
function openActivitySheet() {
  const box = h('div', null, h('div', { class: 'small muted' }, 'Yüklənir…'));
  openSheet('Fəaliyyət tarixçəsi', box);
  loadActivity(300).then((rows) => box.replaceChildren(h('div', { class: 'act-list' }, rows.map(activityRow)))).catch((e) => box.replaceChildren(h('div', { class: 'note warn' }, errText(e))));
}
const BK = { auto: 'Avtomatik', manual: 'Əl ilə', before_restore: 'Bərpadan əvvəl' };
function backupsCard() {
  const box = h('div', null, h('div', { class: 'small muted' }, 'Yüklənir…'));
  const load = async () => {
    const { data, error } = await sb.from('backups').select('id, kind, counts, created_at').order('created_at', { ascending: false }).limit(40);
    if (error) throw error;
    box.replaceChildren(
      h('button', { class: 'btn primary block', style: 'margin-bottom:12px', onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { const { error } = await sb.rpc('backup_now'); if (error) throw error; toast('Ehtiyat nüsxə çıxarıldı'); await load(); } catch (er) { toast(errText(er)); e.currentTarget.disabled = false; }
      } }, 'İndi ehtiyat nüsxə çıxar'),
      data.length ? h('div', { class: 'list' }, data.map((b) => h('button', { class: 'item', onclick: () => openBackupSheet(b) },
        h('div', { class: 'avatar' }, icon('box')),
        h('div', { class: 'item-main' }, h('div', { class: 'item-title num' }, fmtDT(b.created_at)),
          h('div', { class: 'item-sub' }, `${BK[b.kind] || b.kind} · ${b.counts.products} məhsul · ${b.counts.sales} satış · ${b.counts.expenses} xərc`)),
        icon('chev'))))
        : h('div', { class: 'small muted' }, 'Hələ ehtiyat nüsxə yoxdur.'));
  };
  load().catch((e) => box.replaceChildren(h('div', { class: 'note warn' }, errText(e))));
  return h('div', { class: 'card section' }, h('div', { class: 'section-title' }, 'Ehtiyat nüsxələr'),
    h('div', { class: 'small muted', style: 'margin-bottom:12px' }, 'Hər gecə avtomatik çıxarılır, son 30 gün saxlanılır. Səhvən nəsə silinsə, istənilən günə qayıda bilərsən. Məhsul şəkilləri ehtiyat nüsxəyə daxil deyil.'),
    box);
}
function openBackupSheet(b) {
  let close;
  close = openSheet('Ehtiyat nüsxə', h('div', null,
    h('div', { class: 'card', style: 'box-shadow:none;background:var(--bg);margin-bottom:14px' },
      [['Tarix', fmtDT(b.created_at)], ['Növ', BK[b.kind] || b.kind], ['Məhsul', b.counts.products], ['Satış', b.counts.sales], ['Xərc', b.counts.expenses]]
        .map(([k, v]) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, k), h('span', { class: 'num' }, String(v))))),
    h('button', { class: 'btn block', style: 'margin-bottom:10px', onclick: async () => {
      try {
        const { data, error } = await sb.from('backups').select('data').eq('id', b.id).single(); if (error) throw error;
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data.data, null, 1)], { type: 'application/json' })), download: `eloriastore-ehtiyat-${b.created_at.slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove();
      } catch (e) { toast(errText(e)); }
    } }, 'Fayl kimi telefona yüklə'),
    h('button', { class: 'btn danger block', onclick: () => { close(); confirmSheet('Bu günə qayıt?', `Bütün məhsullar, satışlar, xərclər və ayarlar ${fmtDT(b.created_at)} vəziyyətinə qaytarılacaq. Ondan sonra edilən dəyişikliklər silinəcək. Amma narahat olma: bərpadan əvvəl indiki vəziyyətin də ehtiyat nüsxəsi avtomatik çıxarılır.`, 'Bərpa et', async () => {
      try { const { error } = await sb.rpc('restore_backup', { bid: b.id }); if (error) throw error; await loadAll(); toast('Bərpa edildi'); render(); } catch (e) { toast(errText(e)); }
    }); } }, 'Bu günə qayıt (bərpa et)')
  ));
}
function viewSettings() {
  const f = fees();
  const feeInputs = Object.keys(f).map((k) => [k, h('input', { class: 'input', inputmode: 'decimal', value: String(f[k]).replace('.', ',') })]);
  const ts = tiers();
  const tierInputs = ts.map((t) => ({ min: h('input', { class: 'input', inputmode: 'decimal', value: String(t.min) }), ...Object.fromEntries(PACKAGES.map((p) => [p, h('input', { class: 'input', inputmode: 'decimal', value: String(t[p] ?? 0).replace('.', ',') })])) }));
  const payDays = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: '0', max: '60', value: String(payoutDays()) });
  const lowM = h('input', { class: 'input', inputmode: 'decimal', value: String(S.settings?.low_margin ?? 15).replace('.', ',') });
  const taxP = h('input', { class: 'input', inputmode: 'decimal', value: String(taxPct()).replace('.', ',') });
  const newCat = h('input', { class: 'input', placeholder: 'Yeni kateqoriya' });
  const saveTariffs = async (e) => {
    const pf = Object.fromEntries(feeInputs.map(([k, i]) => [k, num(i.value) ?? 0]));
    const dt = tierInputs.map((t) => ({ min: num(t.min.value) ?? 0, ...Object.fromEntries(PACKAGES.map((p) => [p, num(t[p].value) ?? 0])) }));
    e.target.disabled = true;
    try {
      await run(async () => { const { data, error } = await sb.from('settings').update({ payment_fees: pf, delivery_tiers: dt, low_margin: num(lowM.value) ?? 15, tax_pct: Math.min(50, Math.max(0, num(taxP.value) ?? 2)), payout_business_days: Math.min(60, Math.max(0, parseInt(payDays.value, 10) || 0)), updated_at: new Date().toISOString() }).eq('user_id', S.user.id).select().single(); if (error) throw error; S.settings = data; }, 'Tariflər yadda saxlandı');
      render();
    } finally { e.target.disabled = false; }
  };
  const tab = S.setTab || 'general';
  const tabs = [['general', 'Ümumi'], ['users', 'İstifadəçilər'], ['tariffs', 'Tariflər'], ['data', 'Məlumat']];
  const catCard = h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Kateqoriyalar'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 10px' }, 'Məhsul formasındakı kateqoriya siyahısı. Silmək üçün üstünə bas: məhsullar dəyişmir.'),
    h('div', { class: 'chips', style: 'flex-wrap:wrap;margin-bottom:12px' }, S.categories.map((c) => h('button', { class: 'chip', title: 'Silmək üçün bas', onclick: () => confirmSheet('Kateqoriyanı sil?', `“${c.name}” siyahıdan silinəcək. Məhsullar dəyişməyəcək.`, 'Sil', async () => {
      await run(async () => { const { error } = await sb.from('categories').delete().eq('id', c.id); if (error) throw error; S.categories = S.categories.filter((x) => x.id !== c.id); }, 'Silindi'); render();
    }) }, c.name, ' ×'))),
    h('div', { class: 'btn-row' }, newCat, h('button', { class: 'btn', style: 'flex:none', onclick: async () => {
      const n = newCat.value.trim(); if (!n) return;
      await run(async () => { const { data, error } = await sb.from('categories').insert({ name: n }).select().single(); if (error) throw error; S.categories.push(data); S.categories.sort((a, b) => a.name.localeCompare(b.name)); }, 'Əlavə edildi'); render();
    } }, 'Əlavə et')));
  const accountCard = h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Hesab'),
    h('div', { class: 'kv' }, h('span', { class: 'muted' }, 'Email'), h('span', null, S.user.email)),
    h('div', { class: 'small muted', style: 'margin:10px 0 12px' }, 'Telefonda tətbiq kimi açmaq üçün: iPhone-da Safari → Paylaş → Ana ekrana əlavə et; Android-də brauzer menyusu → Ana ekrana əlavə et.'),
    h('button', { class: 'btn danger block', onclick: async () => { await sb.auth.signOut({ scope: 'local' }); } }, 'Çıxış'));
  const tariffCard = h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Ödəniş faizləri (%)'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 10px' }, 'Birmarket ödəniş üsuluna görə satışdan bu faizi tutur.'),
    h('div', { class: 'fee-grid' }, feeInputs.map(([k, i]) => field(k, i))),
    h('div', { class: 'section-title', style: 'margin-top:18px' }, 'Çatdırılma haqqı (AZN)'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 8px' }, 'Sifariş məbləği “Başlanğıc”dan yuxarıdırsa, həmin sətir tətbiq olunur.'),
    h('div', { style: 'overflow-x:auto' }, h('table', { class: 'tier-table' },
      h('thead', null, h('tr', null, h('th', null, 'Başlanğıc'), PACKAGES.map((p) => h('th', null, p)))),
      h('tbody', null, tierInputs.map((t) => h('tr', null, h('td', null, t.min), PACKAGES.map((p) => h('td', null, t[p]))))))),
    h('div', { class: 'section-title', style: 'margin-top:18px' }, 'Hədlər'),
    h('div', { class: 'row2' }, field('Aşağı marja həddi (%)', lowM, 'Bundan aşağı marja sarı görünür'), field('Ödəniş müddəti (iş günü)', payDays, 'Birmarket pulu neçə günə köçürür')),
    h('div', { class: 'row2' }, field('Sadələşdirilmiş vergi (%)', taxP, 'Yalnız Hesabatda xatırlatma üçün'), h('div')),
    h('button', { class: 'btn primary block', style: 'margin-top:6px', onclick: saveTariffs }, 'Tarifləri yadda saxla'));
  const csvCard = h('div', { class: 'card section' },
    h('div', { class: 'section-title' }, 'Məlumatları yüklə (Excel / CSV)'),
    h('div', { class: 'small muted', style: 'margin:-4px 0 10px' }, 'Bütün qeydlər bir fayl kimi. Aylıq hesabat üçün Paneldəki “Hesabat” düyməsini işlət.'),
    h('div', { class: 'btn-row', style: 'flex-wrap:wrap' },
      h('button', { class: 'btn', onclick: () => exportCSV('satislar') }, 'Satışlar'),
      h('button', { class: 'btn', onclick: () => exportCSV('mehsullar') }, 'Məhsullar'),
      h('button', { class: 'btn', onclick: () => exportCSV('xercler') }, 'Xərclər')));
  const content = tab === 'users' ? [membersCard(), activityCard()]
    : tab === 'tariffs' ? [tariffCard]
    : tab === 'data' ? [backupsCard(), csvCard]
    : [themeCard(), pushCard(), catCard, accountCard];
  return h('div', null, topbar('Ayarlar'),
    h('div', { class: 'seg seg-wide set-tabs' }, tabs.map(([id, l]) => h('button', { class: tab === id ? 'active' : '', onclick: () => { S.setTab = id; render(); } }, l))),
    content);
}
function exportCSV(kind) {
  const esc = (v) => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const dec = (n) => n == null ? '' : String(round2(n)).replace('.', ',');
  let rows;
  if (kind === 'satislar') rows = [['Tarix', 'SKU', 'Məhsul', 'Kateqoriya', 'Say', 'Qiymət', 'Satış', 'Kanal', 'Ödəniş', 'Status', 'Tutulma', 'Hesaba köçən', 'Alış dəyəri', 'Xalis qazanc', 'Qeyd'],
    ...S.sales.map((s) => { const c = saleCalc(s); return [fmtDate(s.date), c.product.sku, c.product.name, c.product.category, s.qty, dec(s.unit_price), dec(c.revenue), isDirect(s) ? 'Əldən' : 'Birmarket', s.payment_method, s.status, dec(c.ded), dec(c.payout), dec(c.cost), dec(c.profit), s.note]; })];
  else if (kind === 'mehsullar') rows = [['SKU', 'Ad', 'Kateqoriya', 'Alış', 'Satış', 'Komissiya %', 'Bağlama', 'Alınıb', 'Satılıb', 'Qalıq', 'Status'],
    ...S.products.map((p) => [p.sku, p.name, p.category, dec(p.purchase_price), dec(p.sale_price), dec(p.commission_pct), p.package_type, p.purchased_qty, soldQty(p.id), stockOf(p), stockStatus(p).label])];
  else rows = [['Tarix', 'Növ', 'Təsvir', 'Məbləğ'], ...S.expenses.map((e) => [fmtDate(e.date), e.type, e.description, dec(e.amount)])];
  const csv = '\ufeff' + rows.map((r) => r.map(esc).join(';')).join('\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `${kind}-${localISO()}.csv` });
  document.body.append(a); a.click(); a.remove();
}

/* ---------- boot ---------- */
let booting = false;
const isAuthError = (e) => /jwt|refresh token|session.*(not found|missing|expired)|not authenticated|401/i.test((e && (e.message || e.code || e.status)) + '');
async function boot() {
  if (booting) return;
  booting = true;
  try { await bootInner(); } finally { booting = false; }
}
async function bootInner() {
  const sess = sb.auth.getSession();
  // keep the opening screen (logo + name) up for a moment so it doesn't just flash
  await new Promise((r) => setTimeout(r, Math.max(0, 900 - performance.now())));
  const { data, error: sErr } = await sess;
  if (sErr && isAuthError(sErr)) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); renderAuth('login', 'Girişin vaxtı bitib. Yenidən daxil ol.'); return; }
  S.session = data.session; S.user = data.session?.user || null;
  if (!S.user) { renderAuth(); return; }
  try {
    const { data: mem, error: mErr } = await sb.from('members').select('*').eq('user_id', S.user.id).maybeSingle();
    if (mErr) throw mErr;
    S.role = mem ? mem.role : 'owner'; S.storeId = mem ? mem.store_id : S.user.id;
    if (!mem) { const { error } = await sb.rpc('init_my_account'); if (error) throw error; }
    await loadAll();
    document.body.classList.toggle('ro', !canEdit());
  } catch (e) {
    if (isAuthError(e)) { S.user = null; await sb.auth.signOut({ scope: 'local' }).catch(() => {}); renderAuth('login', 'Girişin vaxtı bitib. Yenidən daxil ol.'); return; }
    $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'auth-card' }, h('h1', null, 'Yüklənmədi'), h('p', { class: 'muted' }, errText(e)), h('button', { class: 'btn primary block', onclick: boot }, 'Yenidən cəhd et'))));
    return;
  }
  const hv = location.hash.slice(1);
  if (['panel', 'orders', 'products', 'expenses', 'cash', 'stock', 'report', 'calc', 'settings', 'more'].includes(hv)) S.view = hv;
  render();
  setTimeout(backfillThumbs, 1500);
  setTimeout(pushSync, 3000);
}
let recovering = false;
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') { recovering = true; renderNewPassword(); return; }
  if (recovering) return;
  if (event === 'SIGNED_IN' && !S.user && !booting) boot();
  if (event === 'SIGNED_OUT') { S.user = null; S.role = null; S.stockPurchases = []; S.storeId = null; S.members = null; document.body.classList.remove('ro'); S.products = []; S.sales = []; S.expenses = []; $sheet.replaceChildren(); renderAuth(); }
  if (session) S.session = session;
});
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== S.view && S.user) { S.view = v; render(); } });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installPrompt = e; if (S.user && S.view === 'panel') render(); });
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
  // when a new version takes over, reload once so the new screens appear
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && navigator.serviceWorker.controller) { reloaded = true; location.reload(); } });
}
boot();
// charts are drawn to the window width: redraw the panel when the width changes a lot (rotation, desktop resize)
let lastW = window.innerWidth, rzT;
window.addEventListener('resize', () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 80 && S.user && S.view === 'panel' && !document.querySelector('.sheet')) { lastW = window.innerWidth; render(); } }, 250);
});
