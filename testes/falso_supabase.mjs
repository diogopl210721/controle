// Substituto local do Supabase (login + RPC) usado só nos testes automáticos.
// Executa as mesmas funções SQL, com o papel "authenticated" e RLS ativo.
import http from 'node:http'; import pg from 'pg'; import crypto from 'node:crypto'
const pool = new pg.Pool({ connectionString: process.env.PGURL ?? 'postgres://postgres@127.0.0.1:55432/ormelez_teste' })
const segredo = crypto.randomBytes(16)
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const assinar = c => { const a = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(c); return a + '.' + crypto.createHmac('sha256', segredo).update(a).digest('base64url') }
const ler = t => { const [h, p, s] = (t ?? '').split('.'); if (!s || crypto.createHmac('sha256', segredo).update(h + '.' + p).digest('base64url') !== s) return null; const c = JSON.parse(Buffer.from(p, 'base64url')); return c.exp > Date.now() / 1000 ? c : null }
const corpo = r => new Promise(ok => { let b = ''; r.on('data', d => b += d).on('end', () => ok(b ? JSON.parse(b) : {})) })
http.createServer(async (req, res) => {
  const env = (s, o) => { res.writeHead(s, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }); res.end(o === undefined ? '' : typeof o === 'string' ? o : JSON.stringify(o)) }
  if (req.method === 'OPTIONS') return env(200)
  const u = new URL(req.url, 'http://x'), b = await corpo(req), claims = ler((req.headers.authorization ?? '').slice(7))
  const user = x => ({ id: x.id, aud: 'authenticated', role: 'authenticated', email: x.email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() })
  if (u.pathname === '/auth/v1/token') {
    const q = await pool.query('select * from auth.users where email=$1 and encrypted_password=$2', [b.email, b.password])
    if (!q.rowCount) return env(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
    const x = q.rows[0], exp = Math.floor(Date.now() / 1000) + 3600
    return env(200, { access_token: assinar({ sub: x.id, role: 'authenticated', email: x.email, exp }), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r' + x.id, user: user(x) })
  }
  if (u.pathname === '/auth/v1/user' && req.method === 'PUT' && claims) { await pool.query('update auth.users set encrypted_password=$1 where id=$2', [b.password, claims.sub]); return env(200, user({ id: claims.sub, email: claims.email })) }
  if (u.pathname === '/auth/v1/user') return claims ? env(200, user({ id: claims.sub, email: claims.email })) : env(401, { msg: 'invalid' })
  if (u.pathname.startsWith('/auth/v1/')) return env(204)
  const f = u.pathname.match(/^\/rest\/v1\/rpc\/(ieq_[a-z_]+)$/)?.[1]
  if (!f) return env(404, { message: 'nao encontrado' })
  if (req.headers.authorization && !claims) return env(401, { code: 'PGRST301', message: 'JWT invalid' })
  const c = await pool.connect()
  try {
    await c.query('begin'); await c.query(`set local role ${claims ? 'authenticated' : 'anon'}`)
    await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(claims ?? {})])
    const r = await c.query(`select public.${f}(p => $1::jsonb)::text r`, [JSON.stringify(b.p ?? {})])
    await c.query('commit'); env(200, r.rows[0].r ?? 'null')
  } catch (e) { await c.query('rollback'); env(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message }) } finally { c.release() }
}).listen(54999, () => console.log('supabase falso em 54999'))
