// APLsafe API (Neon Function). Sem dependências: SQL pelo endpoint HTTP do Neon, JWT via WebCrypto.
// Rotas:
//   GET    /recipes            receitas públicas (+ as privadas do usuário, se vier token)
//   POST   /recipes            cria receita privada (precisa de login)
//   PUT    /recipes/:id        edita receita privada do próprio usuário
//   DELETE /recipes/:id        apaga receita privada do próprio usuário
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://aplsafe.netlify.app').split(',');
const CATS = new Set(['doce', 'salgado', 'cafe']);

function cors(req) {
  const o = req.headers.get('origin');
  return {
    'Access-Control-Allow-Origin': o && ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'authorization,content-type',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}
const json = (req, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors(req) } });

/* ---------- SQL via HTTP ---------- */
const dbUrl = new URL(process.env.DATABASE_URL);
const sqlEndpoint = 'https://' + dbUrl.hostname.replace(/^[^.]+\./, 'api.') + '/sql';
async function sql(query, params = []) {
  const r = await fetch(sqlEndpoint, {
    method: 'POST',
    headers: { 'Neon-Connection-String': process.env.DATABASE_URL, 'content-type': 'application/json' },
    body: JSON.stringify({ query, params }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error('sql ' + r.status + ' ' + (body && body.message));
  return body.rows;
}
const COLS = `id, title, category, time_text, yield_text, ingredients, steps, tip, reviewed, owner_id is not null as mine, updated_at`;
async function list(q, params) {
  const rows = await sql(`select coalesce(json_agg(r), '[]'::json)::text as data from (${q}) r`, params);
  return JSON.parse(rows[0].data);
}

/* ---------- JWT (Neon Auth) ---------- */
let jwksCache = { at: 0, keys: [] };
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
async function jwks(force) {
  if (!force && Date.now() - jwksCache.at < 3600e3 && jwksCache.keys.length) return jwksCache.keys;
  const r = await fetch(process.env.NEON_AUTH_JWKS_URL);
  jwksCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  return jwksCache.keys;
}
const ALG = {
  EdDSA: [{ name: 'Ed25519' }, { name: 'Ed25519' }],
  RS256: [{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, { name: 'RSASSA-PKCS1-v1_5' }],
  ES256: [{ name: 'ECDSA', namedCurve: 'P-256' }, { name: 'ECDSA', hash: 'SHA-256' }],
};
async function userFrom(req) {
  const h = req.headers.get('authorization') || '';
  if (!/^bearer /i.test(h) || !process.env.NEON_AUTH_JWKS_URL) return null;
  const tok = h.slice(7).trim();
  const [h64, p64, s64] = tok.split('.');
  if (!s64) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64u(h64)));
    const pay = JSON.parse(new TextDecoder().decode(b64u(p64)));
    const alg = ALG[head.alg];
    if (!alg) return null;
    let jwk = (await jwks()).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await jwks(true)).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, alg[0], false, ['verify']);
    const ok = await crypto.subtle.verify(alg[1], key, b64u(s64), new TextEncoder().encode(h64 + '.' + p64));
    if (!ok) return null;
    const now = Date.now() / 1000;
    if (pay.exp && now > pay.exp + 30) return null;
    if (pay.nbf && now < pay.nbf - 30) return null;
    const iss = new URL(process.env.NEON_AUTH_BASE_URL).origin;
    if (pay.iss && new URL(pay.iss).origin !== iss) return null;
    return typeof pay.sub === 'string' && pay.sub ? pay.sub : null;
  } catch {
    return null;
  }
}

/* ---------- validação ---------- */
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v, maxItems, maxLen) =>
  Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];
function clean(b) {
  const title = str(b.title, 160);
  if (!title) return { error: 'Dê um nome para a receita.' };
  const ingredients = arr(b.ingredients, 60, 300);
  if (!ingredients.length) return { error: 'Escreva pelo menos um ingrediente.' };
  return {
    title,
    category: CATS.has(b.category) ? b.category : 'salgado',
    time_text: str(b.time_text, 40) || null,
    yield_text: str(b.yield_text, 40) || null,
    ingredients,
    steps: arr(b.steps, 60, 1000),
    tip: str(b.tip, 1000) || null,
  };
}

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/recipes(?:\/(\d+))?\/?$/);
    try {
      if (url.pathname === '/' || url.pathname === '/health') return json(req, { ok: true });
      if (!m) return json(req, { error: 'Rota não encontrada.' }, 404);
      const id = m[1] ? Number(m[1]) : null;
      const user = await userFrom(req);

      if (req.method === 'GET' && !id) {
        const rows = user
          ? await list(`select ${COLS} from recipes where owner_id is null or owner_id = $1 order by (owner_id is null), updated_at desc, id`, [user])
          : await list(`select ${COLS} from recipes where owner_id is null order by id`, []);
        return json(req, { recipes: rows, signedIn: !!user });
      }
      if (!user) return json(req, { error: 'Entre na sua conta para salvar receitas.' }, 401);

      if (req.method === 'POST' && !id) {
        const r = clean(await req.json().catch(() => ({})));
        if (r.error) return json(req, r, 400);
        const [{ n }] = await sql('select count(*)::int as n from recipes where owner_id = $1', [user]);
        if (n >= 500) return json(req, { error: 'Limite de 500 receitas atingido.' }, 400);
        const out = await list(
          `insert into recipes (owner_id,title,category,time_text,yield_text,ingredients,steps,tip) values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8) returning ${COLS}`,
          [user, r.title, r.category, r.time_text, r.yield_text, JSON.stringify(r.ingredients), JSON.stringify(r.steps), r.tip]
        );
        return json(req, { recipe: out[0] }, 201);
      }
      if (req.method === 'PUT' && id) {
        const r = clean(await req.json().catch(() => ({})));
        if (r.error) return json(req, r, 400);
        const out = await list(
          `update recipes set title=$3,category=$4,time_text=$5,yield_text=$6,ingredients=$7::jsonb,steps=$8::jsonb,tip=$9,updated_at=now() where id=$1 and owner_id=$2 returning ${COLS}`,
          [id, user, r.title, r.category, r.time_text, r.yield_text, JSON.stringify(r.ingredients), JSON.stringify(r.steps), r.tip]
        );
        if (!out.length) return json(req, { error: 'Receita não encontrada.' }, 404);
        return json(req, { recipe: out[0] });
      }
      if (req.method === 'DELETE' && id) {
        const out = await list('delete from recipes where id=$1 and owner_id=$2 returning id', [id, user]);
        if (!out.length) return json(req, { error: 'Receita não encontrada.' }, 404);
        return json(req, { deleted: id });
      }
      return json(req, { error: 'Método não permitido.' }, 405);
    } catch (e) {
      console.error(e);
      return json(req, { error: 'Erro no servidor. Tente de novo em instantes.' }, 500);
    }
  },
};
