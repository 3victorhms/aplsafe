// APLsafe API (Neon Function). Sem dependências: SQL pelo endpoint HTTP do Neon, JWT via WebCrypto.
// Rotas:
//   GET    /recipes            receitas públicas (+ as privadas do usuário, se vier token)
//   POST   /recipes            cria receita privada (precisa de login)
//   PUT    /recipes/:id        edita receita privada do próprio usuário
//   DELETE /recipes/:id        apaga receita privada do próprio usuário
//   GET    /labels/:code       último texto de ingredientes enviado por usuários para um código
//   POST   /labels             envia/corrige o texto lido de uma foto do rótulo (precisa de login)
//                               {code, ingredients_text, product_name?, photo? (JPEG em base64), send_off?}
//                               send_off: também manda foto e texto ao Open Food Facts com a conta do app
//   GET    /saved              favoritos e lista de compras do usuário
//   PUT    /saved/:code        cria/atualiza um produto salvo (sem favorito e sem lista = apaga)
//   POST   /saved/clear-checked tira da lista os itens já comprados
//   GET    /ratings?kind=recipe        totais de todas as receitas (+ o voto do usuário)
//   GET    /ratings?kind=product&ref=X totais de um produto (+ o voto do usuário)
//   PUT    /ratings            vota {kind, ref, value: 1 | -1 | 0} (precisa de login)
//   GET    /profile            perfil (nome, rigor, recado do cartão) e últimas consultas do usuário
//   PUT    /profile            salva o perfil {name, may, lac, other, card_note} (other = outras alergias, só avisos)
//   PUT    /history            troca as últimas consultas {items: [{ref, name, lv, at}]} (até 20)
//   DELETE /history            apaga as últimas consultas
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://aplsafe.netlify.app').split(',');
const CATS = new Set(['doce', 'salgado', 'cafe']);
const OTHER = new Set(['trigo', 'ovo', 'soja', 'amendoim', 'castanhas', 'peixe', 'crustaceos', 'latex']);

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
  // insert/update/delete ... returning só podem ficar num WITH, não num subselect
  const write = /^\s*(insert|update|delete)\b/i.test(q);
  const rows = await sql(write
    ? `with r as (${q}) select coalesce(json_agg(r), '[]'::json)::text as data from r`
    : `select coalesce(json_agg(r), '[]'::json)::text as data from (${q}) r`, params);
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

/* ---------- contribuição ao Open Food Facts ----------
   Conta única do app no OFF (OFF_USER/OFF_PASSWORD, segredos da função). Cada pessoa vai com um
   app_uuid próprio (hash salgado do id), para o OFF poder bloquear alguém sem bloquear o app.
   OFF_HOST permite testar no servidor de testes (https://world.openfoodfacts.net). */
const OFF_HOST = (process.env.OFF_HOST || 'https://world.openfoodfacts.org').replace(/\/$/, '');
const OFF_UA = `APLsafe/1.0 (${process.env.OFF_CONTACT || 'https://aplsafe.netlify.app'})`;
const offReady = () => !!(process.env.OFF_USER && process.env.OFF_PASSWORD);
async function appUuid(user) {
  const salt = process.env.OFF_UUID_SALT || process.env.OFF_PASSWORD;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + user));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function offPost(path, form) {
  const r = await fetch(OFF_HOST + path, {
    method: 'POST', body: form, headers: { 'User-Agent': OFF_UA }, signal: AbortSignal.timeout(25000),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body) throw new Error(`OFF ${path} ${r.status}`);
  return body;
}
async function sendToOFF({ user, code, text, name, photo }) {
  const auth = () => {
    const f = new FormData();
    f.set('user_id', process.env.OFF_USER);
    f.set('password', process.env.OFF_PASSWORD);
    f.set('code', code);
    f.set('app_name', 'APLsafe');
    f.set('app_version', '1.0');
    return f;
  };
  const uuid = await appUuid(user);
  // o que o OFF já tem: não sobrescrever ingredientes nem nome que outra pessoa já pôs
  let cur = null;
  try {
    const r = await fetch(`${OFF_HOST}/api/v2/product/${code}?fields=product_name,ingredients_text,ingredients_text_pt`, {
      headers: { 'User-Agent': OFF_UA }, signal: AbortSignal.timeout(10000),
    });
    const j = await r.json().catch(() => null);
    cur = j && j.status === 1 ? j.product || {} : null;
  } catch { /* sem leitura, segue como produto novo */ }
  const done = [];
  const hasText = !!(cur && (cur.ingredients_text_pt || cur.ingredients_text));
  if (!hasText || !cur) {
    const f = auth();
    f.set('app_uuid', uuid);
    f.set('lang', 'pt');
    if (!hasText) f.set('ingredients_text_pt', text);
    if (!cur) f.set('countries', 'en:brazil');
    if (name && !(cur && cur.product_name)) f.set('product_name_pt', name);
    f.set('comment', 'Ingredientes lidos de foto do rótulo e conferidos por um usuário do APLsafe');
    const j = await offPost('/cgi/product_jqm2.pl', f);
    if (j.status !== 1) throw new Error('OFF jqm2: ' + (j.status_verbose || 'falhou'));
    done.push('text');
  }
  if (photo) {
    const f = auth();
    f.set('app_uuid', uuid);
    f.set('imagefield', 'ingredients_pt');
    f.set('imgupload_ingredients_pt', new Blob([photo], { type: 'image/jpeg' }), `${code}-ingredientes.jpg`);
    const j = await offPost('/cgi/product_image_upload.pl', f);
    // "status not ok" com imagem repetida não é erro grave: a foto já está lá
    if (j.status !== 'status ok' && !/already|déjà|exist/i.test(String(j.debug || j.error || ''))) throw new Error('OFF imagem: ' + (j.debug || j.error || j.status));
    done.push('photo');
  }
  return done;
}

/* ---------- textos de rótulo enviados por usuários ---------- */
const CODE = /^[0-9]{8,14}$/;
const LCOLS = `code, product_name, ingredients_text, updated_at`;
async function labels(req, url) {
  const code = (url.pathname.match(/^\/labels\/([0-9]{8,14})\/?$/) || [])[1];
  if (req.method === 'GET' && code) {
    const out = await list(`select ${LCOLS}, (select count(*)::int from label_texts where code = $1) as sources from label_texts where code = $1 order by updated_at desc limit 1`, [code]);
    return json(req, { label: out[0] || null });
  }
  if (req.method !== 'POST' || url.pathname.replace(/\/$/, '') !== '/labels') return json(req, { error: 'Rota não encontrada.' }, 404);
  const user = await userFrom(req);
  if (!user) return json(req, { error: 'Entre na sua conta para compartilhar o rótulo.' }, 401);
  const b = await req.json().catch(() => ({}));
  const c = str(b.code, 14), text = str(b.ingredients_text, 4000), name = str(b.product_name, 200) || null;
  if (!CODE.test(c)) return json(req, { error: 'Código de barras inválido.' }, 400);
  if (text.length < 3) return json(req, { error: 'O texto dos ingredientes está vazio.' }, 400);
  let photo = null;
  if (typeof b.photo === 'string' && b.photo) {
    if (b.photo.length > 2_400_000 || !/^[A-Za-z0-9+/]+=*$/.test(b.photo)) return json(req, { error: 'A foto está grande demais.' }, 413);
    photo = Buffer.from(b.photo, 'base64');
    if (photo[0] !== 0xff || photo[1] !== 0xd8) return json(req, { error: 'A foto precisa ser JPEG.' }, 400);
  }
  const [{ n }] = await sql(`select count(*)::int as n from label_texts where user_id = $1 and updated_at > now() - interval '1 day'`, [user]);
  if (n >= 40) return json(req, { error: 'Você já enviou muitos rótulos hoje. Tente de novo amanhã.' }, 429);
  const out = await list(
    `insert into label_texts (code, user_id, product_name, ingredients_text, photo) values ($1,$2,$3,$4,$5)
     on conflict (code, user_id) do update set ingredients_text = excluded.ingredients_text, product_name = coalesce(excluded.product_name, label_texts.product_name),
       photo = coalesce(excluded.photo, label_texts.photo), updated_at = now()
     returning ${LCOLS}`,
    [c, user, name, text, photo ? photo.toString('base64') : null]
  );
  let off = { status: 'skipped' };
  if (b.send_off === true) {
    if (!offReady()) off = { status: 'not_configured' };
    else {
      try {
        const done = await sendToOFF({ user, code: c, text, name, photo });
        off = { status: 'sent', done, url: `${OFF_HOST}/product/${c}` };
      } catch (e) {
        console.error('off', c, e && e.message);
        off = { status: 'error' };
      }
      await sql(`update label_texts set off_status = $3, off_at = now() where code = $1 and user_id = $2`, [c, user, off.status]).catch(() => {});
    }
  }
  return json(req, { label: out[0], off }, 201);
}

/* ---------- favoritos e lista de compras ---------- */
const SCOLS = `code, name, brand, image, verdict, favorite, in_list, checked, fingerprint, alert, updated_at`;
const VERD = new Set(['ok', 'wa', 'no', 'nd']);
async function saved(req, url) {
  const user = await userFrom(req);
  if (!user) return json(req, { error: 'Entre na sua conta para sincronizar seus produtos.' }, 401);
  const path = url.pathname.replace(/\/$/, '');
  if (req.method === 'GET' && path === '/saved') {
    return json(req, { items: await list(`select ${SCOLS} from saved_products where user_id = $1 order by updated_at desc`, [user]) });
  }
  if (req.method === 'POST' && path === '/saved/clear-checked') {
    await sql(`delete from saved_products where user_id = $1 and in_list and checked and not favorite`, [user]);
    await sql(`update saved_products set in_list = false, checked = false, updated_at = now() where user_id = $1 and in_list and checked`, [user]);
    return json(req, { ok: true });
  }
  const code = (path.match(/^\/saved\/([0-9]{8,14})$/) || [])[1];
  if (req.method === 'PUT' && code) {
    const b = await req.json().catch(() => ({}));
    const fav = !!b.favorite, inl = !!b.in_list;
    if (!fav && !inl) {
      await sql(`delete from saved_products where user_id = $1 and code = $2`, [user, code]);
      return json(req, { deleted: code });
    }
    const name = str(b.name, 200) || 'Produto sem nome';
    const verdict = VERD.has(b.verdict) ? b.verdict : 'nd';
    const image = /^https:\/\/[a-z0-9.-]*openfoodfacts\.org\//.test(b.image || '') ? str(b.image, 500) : null;
    const [{ n }] = await sql(`select count(*)::int as n from saved_products where user_id = $1`, [user]);
    if (n >= 1000) return json(req, { error: 'Limite de 1000 produtos salvos atingido.' }, 400);
    const out = await list(
      `insert into saved_products (user_id, code, name, brand, image, verdict, favorite, in_list, checked, fingerprint, alert) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       on conflict (user_id, code) do update set name = excluded.name, brand = excluded.brand, image = excluded.image, verdict = excluded.verdict,
         favorite = excluded.favorite, in_list = excluded.in_list, checked = excluded.checked, fingerprint = excluded.fingerprint, alert = excluded.alert, updated_at = now()
       returning ${SCOLS}`,
      [user, code, name, str(b.brand, 200) || null, image, verdict, fav, inl, inl && !!b.checked, str(b.fingerprint, 64) || null, str(b.alert, 300) || null]
    );
    return json(req, { item: out[0] });
  }
  return json(req, { error: 'Rota não encontrada.' }, 404);
}

/* ---------- perfil e últimas consultas ---------- */
async function profile(req, url) {
  const user = await userFrom(req);
  if (!user) return json(req, { error: 'Entre na sua conta para sincronizar o perfil.' }, 401);
  const path = url.pathname.replace(/\/$/, '');
  if (path === '/profile' && req.method === 'GET') {
    const p = await list(`select allergic_name as name, may_contain_unsafe as may, lactose_unsafe as lac, other_allergens as other, card_note, updated_at from profiles where user_id = $1`, [user]);
    const h = await list(`select ref, name, verdict as lv, (extract(epoch from checked_at) * 1000)::bigint as at from history where user_id = $1 order by checked_at desc limit 20`, [user]);
    return json(req, { profile: p[0] || null, history: h });
  }
  if (path === '/profile' && req.method === 'PUT') {
    const b = await req.json().catch(() => ({}));
    const other = Array.isArray(b.other) ? [...new Set(b.other.filter((k) => OTHER.has(k)))] : [];
    const out = await list(
      `insert into profiles (user_id, allergic_name, may_contain_unsafe, lactose_unsafe, card_note, other_allergens) values ($1,$2,$3,$4,$5,array(select jsonb_array_elements_text($6::jsonb)))
       on conflict (user_id) do update set allergic_name = excluded.allergic_name, may_contain_unsafe = excluded.may_contain_unsafe,
         lactose_unsafe = excluded.lactose_unsafe, card_note = excluded.card_note,
         other_allergens = case when $7 then excluded.other_allergens else profiles.other_allergens end, updated_at = now()
       returning allergic_name as name, may_contain_unsafe as may, lactose_unsafe as lac, other_allergens as other, card_note, updated_at`,
      [user, str(b.name, 80), !!b.may, b.lac !== false, str(b.card_note, 400), JSON.stringify(other), Array.isArray(b.other)]);
    return json(req, { profile: out[0] });
  }
  if (path === '/history' && req.method === 'DELETE') {
    await sql(`delete from history where user_id = $1`, [user]);
    return json(req, { ok: true });
  }
  if (path === '/history' && req.method === 'PUT') {
    const b = await req.json().catch(() => ({}));
    const seen = new Set();
    const items = (Array.isArray(b.items) ? b.items : []).map((x) => ({
      ref: str(x && x.ref, 40), name: str(x && x.name, 200), lv: VERD.has(x && x.lv) ? x.lv : 'nd',
      at: new Date(Math.min(Number(x && x.at) || Date.now(), Date.now())).toISOString(),
    })).filter((x) => x.ref && x.name && !seen.has(x.ref + '|' + x.name) && seen.add(x.ref + '|' + x.name)).slice(0, 20);
    await sql(`delete from history where user_id = $1`, [user]);
    if (items.length) await sql(
      `insert into history (user_id, ref, name, verdict, checked_at)
       select $1, x.ref, x.name, x.lv, x.at from jsonb_to_recordset($2::jsonb) as x(ref text, name text, lv text, at timestamptz)`,
      [user, JSON.stringify(items)]);
    return json(req, { ok: true, count: items.length });
  }
  return json(req, { error: 'Rota não encontrada.' }, 404);
}

/* ---------- avaliações da comunidade ---------- */
const KINDS = new Set(['recipe', 'product']);
async function ratings(req, url) {
  const user = await userFrom(req);
  if (req.method === 'GET') {
    const kind = url.searchParams.get('kind'), ref = url.searchParams.get('ref');
    if (!KINDS.has(kind)) return json(req, { error: 'Tipo inválido.' }, 400);
    if (kind === 'product' && !CODE.test(ref || '')) return json(req, { error: 'Código inválido.' }, 400);
    const where = ref ? 'kind = $1 and ref = $2' : 'kind = $1';
    const args = ref ? [kind, ref, user || ''] : [kind, user || ''];
    const u = ref ? '$3' : '$2';
    const rows = await list(
      `select ref, count(*) filter (where value = 1)::int as up, count(*) filter (where value = -1)::int as down,
         max(value) filter (where user_id = ${u})::int as mine
       from ratings where ${where} group by ref`, args);
    return json(req, { ratings: rows });
  }
  if (req.method !== 'PUT') return json(req, { error: 'Método não permitido.' }, 405);
  if (!user) return json(req, { error: 'Entre na sua conta para avaliar.' }, 401);
  const b = await req.json().catch(() => ({}));
  const kind = b.kind, ref = str(b.ref, 40), value = Number(b.value);
  if (!KINDS.has(kind) || !ref || ![1, -1, 0].includes(value)) return json(req, { error: 'Avaliação inválida.' }, 400);
  if (kind === 'product' && !CODE.test(ref)) return json(req, { error: 'Código inválido.' }, 400);
  if (kind === 'recipe') {
    const ok = await sql(`select 1 from recipes where id::text = $1 and owner_id is null`, [ref]);
    if (!ok.length) return json(req, { error: 'Receita não encontrada.' }, 404);
  }
  if (value === 0) await sql(`delete from ratings where user_id = $1 and kind = $2 and ref = $3`, [user, kind, ref]);
  else await sql(
    `insert into ratings (user_id, kind, ref, value) values ($1,$2,$3,$4)
     on conflict (user_id, kind, ref) do update set value = excluded.value, updated_at = now()`, [user, kind, ref, value]);
  const rows = await list(
    `select ref, count(*) filter (where value = 1)::int as up, count(*) filter (where value = -1)::int as down, max(value) filter (where user_id = $3)::int as mine
     from ratings where kind = $1 and ref = $2 group by ref`, [kind, ref, user]);
  return json(req, { rating: rows[0] || { ref, up: 0, down: 0, mine: null } });
}

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/recipes(?:\/(\d+))?\/?$/);
    try {
      if (url.pathname === '/' || url.pathname === '/health') return json(req, { ok: true, off: offReady() });
      if (url.pathname.startsWith('/labels')) return await labels(req, url);
      if (url.pathname.startsWith('/saved')) return await saved(req, url);
      if (url.pathname.replace(/\/$/, '') === '/ratings') return await ratings(req, url);
      if (/^\/(profile|history)\/?$/.test(url.pathname)) return await profile(req, url);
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
