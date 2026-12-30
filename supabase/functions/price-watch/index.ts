// Twice a day: compares our Birmarket prices with the other sellers and sends a phone notice when a rival goes down.
// 'run' comes from the database timer with a secret; everything else needs a signed-in store user.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { productLinks, readOffers } from './parse.ts';
import { notice, toRow, type Row } from './rules.ts';

const SHOP = '/merchant/17325-eloriastore-az';
const ME = '543b680b-d4e7-4800-8cb6-818c1f6bd8c7';
const APP = 'https://revanqarayev1604-ops.github.io/EloriaStore/';
const PUSH_HOST = /(^|\.)(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const must = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

async function config() {
  let c = must(await db.from('push_config').select('*').eq('id', 1).single()) as any;
  if (!c.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    must(await db.from('push_config').update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).eq('id', 1).is('vapid_public', null).select());
    c = must(await db.from('push_config').select('*').eq('id', 1).single());
  }
  return c;
}

async function send(c: any, msg: unknown, userId?: string) {
  let q = db.from('push_subs').select('*'); if (userId) q = q.eq('user_id', userId);
  let ok = 0; const errors: string[] = [];
  for (const s of must(await q) as any[]) {
    try {
      const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg),
        { vapidDetails: { subject: APP, publicKey: c.vapid_public, privateKey: c.vapid_private }, TTL: 43200, urgency: 'high' });
      const h: Record<string, string> = {}; for (const [k, v] of Object.entries(r.headers)) if (k !== 'Content-Length') h[k] = String(v);
      const res = await fetch(r.endpoint, { method: 'POST', headers: h, body: new Uint8Array(r.body as any), redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (res.ok) ok++;
      else if (res.status === 404 || res.status === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); // phone switched it off
      else errors.push(res.status + ' ' + (await res.text()).slice(0, 120));
    } catch (e) { errors.push(String(e).slice(0, 120)); }
  }
  if (errors.length) console.error('push', errors);
  return { ok, errors };
}

const page = async (path: string) => {
  const r = await fetch('https://birmarket.az' + path, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.text();
};

async function check(c: any) {
  const old = new Map((must(await db.from('price_watch').select('*')) as Row[]).map((r) => [r.bm_id, r]));
  const paths = new Map([...old.values()].map((r) => [r.bm_id, r.url]));
  try { for (const p of productLinks(await page(SHOP))) paths.set(p.match(/\d+/)![0], p); } catch (e) { console.error(String(e)); }
  const rows: Row[] = []; const todo = [...paths.values()].slice(0, 150); let failed = 0;
  const worker = async () => {
    for (let p = todo.shift(); p; p = todo.shift()) {
      try {
        const x = readOffers(await page(p)); if (!x) { failed++; continue; }
        const r = toRow(p, x.title, x.offers, ME); if (r) rows.push(r);
      } catch (e) { failed++; console.error(String(e)); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const notes = rows.map((r) => notice(old.get(r.bm_id), r)).filter(Boolean);
  // save first: a repeated run must not send the same notice twice
  if (rows.length) must(await db.from('price_watch').upsert(rows).select('bm_id'));
  const bad = rows.length ? 0 : c.bad_runs + 1;
  must(await db.from('push_config').update({ last_run: new Date().toISOString(), last_count: rows.length, bad_runs: bad }).eq('id', 1).select('id'));
  for (const n of notes) await send(c, n);
  if (bad === 4) await send(c, { title: 'Qiymətlər 2 gündür oxunmur', body: 'Birmarketdə mağazan və ya malların görünmür. Yoxla.', tag: 'bm-bad' });
  return { products: rows.length, failed, notices: notes.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST lazımdır' }, 405);
  try {
    const body = await req.json().catch(() => ({})); const action = String(body.action || '');
    const c = await config();
    if (action === 'run') {
      if (req.headers.get('x-cron-secret') !== c.cron_secret) return json({ error: 'İcazə yoxdur' }, 403);
      return json(await check(c));
    }
    const { data: { user } } = await db.auth.getUser((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!user) return json({ error: 'Giriş edilməyib' }, 401);
    const own = must(await db.from('settings').select('user_id').eq('user_id', user.id).maybeSingle());
    const mem = must(await db.from('members').select('user_id').eq('user_id', user.id).maybeSingle());
    if (!own && !mem) return json({ error: 'İcazə yoxdur' }, 403);

    if (action === 'key') return json({ key: c.vapid_public });
    if (action === 'status') return json({ at: c.last_run, count: c.last_count });
    if (action === 'subscribe') {
      const s = body.sub || {}; let u: URL;
      try { u = new URL(s.endpoint); } catch { return json({ error: 'Bildiriş ünvanı düzgün deyil' }, 400); }
      if (u.protocol !== 'https:' || !PUSH_HOST.test(u.hostname) || !s.keys?.p256dh || !s.keys?.auth) return json({ error: 'Bildiriş ünvanı düzgün deyil' }, 400);
      must(await db.from('push_subs').upsert({ endpoint: s.endpoint, user_id: user.id, p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) }).select('endpoint'));
      return json({ ok: true });
    }
    if (action === 'unsubscribe') { must(await db.from('push_subs').delete().eq('endpoint', String(body.endpoint || '')).eq('user_id', user.id).select('endpoint')); return json({ ok: true }); }
    if (action === 'test') {
      const r = await send(c, { title: 'EloriaStore', body: 'Bildirişlər işləyir ✅ Rəqib qiyməti endirəndə belə yazacağam.', tag: 'test' }, user.id);
      return r.ok ? json(r) : json({ error: 'Bildiriş getmədi. Söndürüb yenidən aç.' }, 502);
    }
    return json({ error: 'Naməlum əməliyyat' }, 400);
  } catch (e) { console.error(e); return json({ error: String((e as Error)?.message || e) }, 500); }
});
