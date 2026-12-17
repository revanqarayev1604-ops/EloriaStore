// Admin-only user management for EloriaStore: the store owner creates partner
// accounts (viewer/editor), changes their role or password, or removes them.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST lazımdır' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: { user }, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !user) return json({ error: 'Giriş edilməyib' }, 401);

    // Only a store owner (someone who is not a member of another store and has a store) is admin.
    const { data: asMember } = await admin.from('members').select('user_id').eq('user_id', user.id).maybeSingle();
    const { data: store } = await admin.from('settings').select('user_id').eq('user_id', user.id).maybeSingle();
    if (asMember || !store) return json({ error: 'Bunu yalnız admin edə bilər' }, 403);
    const owner = user.id;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const role = body.role === 'editor' ? 'editor' : 'viewer';
    const password = String(body.password || '');

    const mine = async (id: string) => {
      const { data } = await admin.from('members').select('user_id').eq('user_id', id).eq('store_id', owner).maybeSingle();
      return !!data;
    };

    if (action === 'create') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Email düzgün deyil' }, 400);
      if (password.length < 6) return json({ error: 'Parol ən azı 6 simvol olmalıdır' }, 400);
      if (email === (user.email || '').toLowerCase()) return json({ error: 'Bu sənin öz emailindir' }, 400);
      await admin.from('signup_invites').upsert({ email });
      try {
        const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        if (error || !created.user) {
          const msg = /already|registered|exists/i.test(error?.message || '') ? 'Bu email ilə hesab artıq var' : (error?.message || 'Hesab açılmadı');
          return json({ error: msg }, 400);
        }
        const { error: mErr } = await admin.from('members').insert({ user_id: created.user.id, store_id: owner, email, role });
        if (mErr) { await admin.auth.admin.deleteUser(created.user.id); return json({ error: mErr.message }, 500); }
        return json({ ok: true, member: { user_id: created.user.id, email, role } });
      } finally {
        await admin.from('signup_invites').delete().eq('email', email);
      }
    }

    const id = String(body.user_id || '');
    if (!id || !(await mine(id))) return json({ error: 'İstifadəçi tapılmadı' }, 404);

    if (action === 'role') {
      const { error } = await admin.from('members').update({ role }).eq('user_id', id);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }
    if (action === 'password') {
      if (password.length < 6) return json({ error: 'Parol ən azı 6 simvol olmalıdır' }, 400);
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }
    if (action === 'remove') {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true });
    }
    return json({ error: 'Naməlum əməliyyat' }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
