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
//   GET    /me                 {admin} do usuário logado
//   GET    /rules              última versão publicada das regras do verificador {version, published_at, rules}
//   GET    /rules/history      versões publicadas (admin)
//   POST   /rules              publica nova versão {rules, note} (admin)
//   GET    /rules/tests        rótulos de teste (admin)
//   POST   /rules/tests        adiciona rótulo de teste {name, text, expected} (admin)
//   DELETE /rules/tests/:id    apaga rótulo de teste (admin)
//   GET    /lists              listas do usuário (as dele e as que entrou por convite, no prazo), com itens e pessoas
//                               (na 1ª vez cria "Lista de compras" com o que estava na lista antiga)
//   POST   /lists              cria lista {name}
//   PUT    /lists/:id          renomeia {name} (dono)          DELETE /lists/:id  apaga (dono)
//   PUT    /lists/:id/items/:code   põe/atualiza item {name, brand, image, verdict, checked, added_by}
//   DELETE /lists/:id/items/:code   tira item          POST /lists/:id/clear-checked  tira os comprados
//   POST   /lists/:id/invite   convite de 6 letras (vale 7 dias) {days: 1|7|30|null = prazo do acesso} (dono)
//   POST   /lists/join         entra numa lista {code}
//   DELETE /lists/:id/members/:uid  dono tira a pessoa; uid "me" = sair da lista
// Cada lista mostra os vereditos com o rigor de quem a criou (may/lac vêm no GET). Perfil e "Já compramos" são de cada um.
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
const WHY = new WeakMap();
const json = (req, body, status = 200) =>
  new Response(JSON.stringify(status === 401 && WHY.has(req) ? { ...body, why: WHY.get(req) } : body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors(req) } });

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
// origens aceitas no "iss" do token: o próprio Neon Auth e o site, que faz proxy de /auth/*
const ISS_OK = () => [new URL(process.env.NEON_AUTH_BASE_URL).origin, 'https://aplsafe.netlify.app'];
async function jwtUser(tok) {
  const [h64, p64, s64] = tok.split('.');
  const head = JSON.parse(new TextDecoder().decode(b64u(h64)));
  const pay = JSON.parse(new TextDecoder().decode(b64u(p64)));
  const alg = ALG[head.alg];
  if (!alg) return [null, 'alg ' + head.alg];
  let jwk = (await jwks()).find((k) => k.kid === head.kid);
  if (!jwk) jwk = (await jwks(true)).find((k) => k.kid === head.kid);
  if (!jwk) return [null, 'kid desconhecido'];
  const key = await crypto.subtle.importKey('jwk', jwk, alg[0], false, ['verify']);
  const ok = await crypto.subtle.verify(alg[1], key, b64u(s64), new TextEncoder().encode(h64 + '.' + p64));
  if (!ok) return [null, 'assinatura'];
  const now = Date.now() / 1000;
  if (pay.exp && now > pay.exp + 30) return [null, 'expirado'];
  if (pay.nbf && now < pay.nbf - 30) return [null, 'nbf'];
  if (pay.iss) {
    let o = '';
    try { o = new URL(pay.iss).origin; } catch {}
    if (!ISS_OK().includes(o)) return [null, 'iss ' + o];
  }
  return typeof pay.sub === 'string' && pay.sub ? [pay.sub, ''] : [null, 'sem sub'];
}
// token de sessão opaco (o SDK devolve este quando não recebe o JWT): confere na tabela de sessões
async function sessionUser(tok) {
  if (!/^[A-Za-z0-9_-]{16,200}$/.test(tok)) return [null, 'formato'];
  const rows = await sql(`select "userId"::text as uid from neon_auth.session where token = $1 and "expiresAt" > now() limit 1`, [tok]);
  return rows[0] ? [rows[0].uid, ''] : [null, 'sessão não encontrada'];
}
async function userFrom(req) {
  const h = req.headers.get('authorization') || '';
  if (!/^bearer /i.test(h)) {
    WHY.set(req, 'sem token');
    return null;
  }
  const tok = h.slice(7).trim();
  let uid = null, why = '';
  try {
    if (tok.split('.').length === 3 && process.env.NEON_AUTH_JWKS_URL) [uid, why] = await jwtUser(tok);
    else [uid, why] = await sessionUser(tok);
  } catch (e) {
    why = 'erro ' + (e && e.message);
  }
  if (!uid) {
    WHY.set(req, why);
    console.warn('auth recusada:', why, '| partes do token:', tok.split('.').length);
  }
  return uid;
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
const SCOLS = `code, name, brand, image, verdict, favorite, in_list, checked, fingerprint, alert, added_by, updated_at`;
const VERD = new Set(['ok', 'wa', 'no', 'nd']);
async function saved(req, url) {
  const me = await userFrom(req);
  if (!me) return json(req, { error: 'Entre na sua conta para sincronizar seus produtos.' }, 401);
  const user = me;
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
      `insert into saved_products (user_id, code, name, brand, image, verdict, favorite, in_list, checked, fingerprint, alert, added_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       on conflict (user_id, code) do update set name = excluded.name, brand = excluded.brand, image = excluded.image, verdict = excluded.verdict,
         favorite = excluded.favorite, in_list = excluded.in_list, checked = excluded.checked, fingerprint = excluded.fingerprint, alert = excluded.alert,
         added_by = coalesce(saved_products.added_by, excluded.added_by), updated_at = now()
       returning ${SCOLS}`,
      [user, code, name, str(b.brand, 200) || null, image, verdict, fav, inl, inl && !!b.checked, str(b.fingerprint, 64) || null, str(b.alert, 300) || null, str(b.added_by, 60) || null]
    );
    return json(req, { item: out[0] });
  }
  return json(req, { error: 'Rota não encontrada.' }, 404);
}

/* ---------- perfil e últimas consultas ---------- */
async function profile(req, url) {
  const me = await userFrom(req);
  if (!me) return json(req, { error: 'Entre na sua conta para sincronizar o perfil.' }, 401);
  const path = url.pathname.replace(/\/$/, '');
  const user = me;
  if (path === '/profile' && req.method === 'GET') {
    const p = await list(`select allergic_name as name, may_contain_unsafe as may, lactose_unsafe as lac, other_allergens as other, card_note, updated_at from profiles where user_id = $1`, [user]);
    const h = await list(`select ref, name, verdict as lv, (extract(epoch from checked_at) * 1000)::bigint as at from history where user_id = $1 order by checked_at desc limit 20`, [me]);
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

async function isAdmin(user) {
  return !!user && (await sql(`select 1 from admins where user_id = $1`, [user])).length > 0;
}

/* ---------- listas de compras (várias, cada uma com convite e prazo) ---------- */
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICOLS = `code, name, brand, image, verdict, checked, added_by, updated_at`;
// quem pode mexer numa lista: o dono ou quem entrou por convite e ainda está no prazo
async function access(user, id) {
  const r = await sql(
    `select l.owner_id = $2 as own from shopping_lists l where l.id = $1 and (l.owner_id = $2 or exists (
       select 1 from list_members m where m.list_id = l.id and m.user_id = $2 and (m.expires_at is null or m.expires_at > now())))`, [id, user]);
  return r.length ? (r[0].own ? 'owner' : 'member') : null;
}
async function allLists(user) {
  return list(
    `select l.id, l.name, l.owner_id = $1 as mine, coalesce(ou.name, 'Sem nome') as owner_name,
       coalesce(p.may_contain_unsafe, false) as may, coalesce(p.lactose_unsafe, true) as lac, p.allergic_name as for_name,
       (select m.expires_at from list_members m where m.list_id = l.id and m.user_id = $1) as my_expires,
       (select coalesce(json_agg(json_build_object('id', case when l.owner_id = $1 then m.user_id end, 'name', coalesce(u.name, 'Sem nome'), 'expires_at', m.expires_at) order by m.added_at), '[]'::json)
          from list_members m left join neon_auth."user" u on u.id::text = m.user_id
          where m.list_id = l.id and (m.expires_at is null or m.expires_at > now())) as members,
       (select coalesce(json_agg(i order by i.checked, i.updated_at desc), '[]'::json)
          from (select ${ICOLS} from list_items where list_id = l.id) i) as items,
       l.updated_at
     from shopping_lists l
       left join neon_auth."user" ou on ou.id::text = l.owner_id
       left join profiles p on p.user_id = l.owner_id
     where l.owner_id = $1 or exists (select 1 from list_members m where m.list_id = l.id and m.user_id = $1 and (m.expires_at is null or m.expires_at > now()))
     order by l.owner_id <> $1, l.created_at`, [user]);
}
async function lists(req, url) {
  const user = await userFrom(req);
  if (!user) return json(req, { error: 'Entre na sua conta para usar listas na nuvem.' }, 401);
  const path = url.pathname.replace(/\/$/, '');
  const body = async () => req.json().catch(() => ({}));
  if (path === '/lists' && req.method === 'GET') {
    if (!(await sql(`select 1 from shopping_lists where owner_id = $1 limit 1`, [user])).length) {
      // primeira vez: cria a lista padrão e traz o que estava na lista antiga (saved_products.in_list)
      const [{ id }] = await sql(`insert into shopping_lists (owner_id, name) values ($1, 'Lista de compras') returning id`, [user]);
      await sql(`insert into list_items (list_id, code, name, brand, image, verdict, checked, added_by, updated_at)
        select $2, code, name, brand, image, verdict, checked, added_by, updated_at from saved_products where user_id = $1 and in_list
        on conflict do nothing`, [user, id]);
      await sql(`update saved_products set in_list = false, checked = false, favorite = true where user_id = $1 and in_list`, [user]);
    }
    return json(req, { lists: await allLists(user) });
  }
  if (path === '/lists' && req.method === 'POST') {
    const name = str((await body()).name, 60);
    if (!name) return json(req, { error: 'Dê um nome para a lista.' }, 400);
    const [{ n }] = await sql(`select count(*)::int as n from shopping_lists where owner_id = $1`, [user]);
    if (n >= 20) return json(req, { error: 'Limite de 20 listas atingido.' }, 400);
    const [{ id }] = await sql(`insert into shopping_lists (owner_id, name) values ($1, $2) returning id`, [user, name]);
    return json(req, { id: Number(id), lists: await allLists(user) }, 201);
  }
  if (path === '/lists/join' && req.method === 'POST') {
    const code = str((await body()).code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const inv = await sql(`select i.list_id, i.access_days, l.owner_id from list_invites i join shopping_lists l on l.id = i.list_id where i.code = $1 and i.expires_at > now()`, [code]);
    if (!inv.length) return json(req, { error: 'Convite não encontrado ou vencido. Peça um novo.' }, 404);
    const { list_id, access_days, owner_id } = inv[0];
    if (owner_id === user) return json(req, { error: 'Essa lista é sua. Mande o convite para a outra pessoa.' }, 400);
    await sql(`insert into list_members (list_id, user_id, expires_at) values ($1, $2, case when $3::int is null then null else now() + make_interval(days => $3::int) end)
      on conflict (list_id, user_id) do update set expires_at = excluded.expires_at, added_at = now()`, [list_id, user, access_days]);
    return json(req, { id: Number(list_id), lists: await allLists(user) });
  }
  const m = path.match(/^\/lists\/(\d{1,12})(?:\/(items|members|invite|clear-checked)(?:\/([A-Za-z0-9-]{1,64}))?)?$/);
  if (!m) return json(req, { error: 'Rota não encontrada.' }, 404);
  const id = Number(m[1]), sub = m[2], arg = m[3];
  const role = await access(user, id);
  if (!role) return json(req, { error: 'Lista não encontrada ou o seu acesso venceu.' }, 404);
  const ownerOnly = () => json(req, { error: 'Só quem criou a lista pode fazer isso.' }, 403);
  if (!sub && req.method === 'PUT') {
    if (role !== 'owner') return ownerOnly();
    const name = str((await body()).name, 60);
    if (!name) return json(req, { error: 'Dê um nome para a lista.' }, 400);
    await sql(`update shopping_lists set name = $2, updated_at = now() where id = $1`, [id, name]);
    return json(req, { ok: true });
  }
  if (!sub && req.method === 'DELETE') {
    if (role !== 'owner') return ownerOnly();
    await sql(`delete from shopping_lists where id = $1`, [id]);
    return json(req, { ok: true });
  }
  if (sub === 'items' && arg && CODE.test(arg) && req.method === 'PUT') {
    const b = await body();
    const name = str(b.name, 200) || 'Produto sem nome';
    const verdict = VERD.has(b.verdict) ? b.verdict : 'nd';
    const image = /^https:\/\/[a-z0-9.-]*openfoodfacts\.org\//.test(b.image || '') ? str(b.image, 500) : null;
    const [{ n }] = await sql(`select count(*)::int as n from list_items where list_id = $1`, [id]);
    if (n >= 300) return json(req, { error: 'Limite de 300 produtos na lista.' }, 400);
    const out = await list(
      `insert into list_items (list_id, code, name, brand, image, verdict, checked, added_by) values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (list_id, code) do update set name = excluded.name, brand = excluded.brand, image = coalesce(excluded.image, list_items.image),
         verdict = excluded.verdict, checked = excluded.checked, added_by = coalesce(list_items.added_by, excluded.added_by), updated_at = now()
       returning ${ICOLS}`,
      [id, arg, name, str(b.brand, 200) || null, image, verdict, !!b.checked, str(b.added_by, 60) || null]);
    await sql(`update shopping_lists set updated_at = now() where id = $1`, [id]);
    return json(req, { item: out[0] });
  }
  if (sub === 'items' && arg && req.method === 'DELETE') {
    await sql(`delete from list_items where list_id = $1 and code = $2`, [id, arg]);
    return json(req, { ok: true });
  }
  if (sub === 'clear-checked' && req.method === 'POST') {
    await sql(`delete from list_items where list_id = $1 and checked`, [id]);
    return json(req, { ok: true });
  }
  if (sub === 'invite' && req.method === 'POST') {
    if (role !== 'owner') return ownerOnly();
    const d = (await body()).days;
    const days = [1, 7, 30].includes(d) ? d : null;
    const code = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ABC[b % ABC.length]).join('');
    await sql(`delete from list_invites where list_id = $1 or expires_at < now()`, [id]);
    await sql(`insert into list_invites (code, list_id, access_days, expires_at) values ($1, $2, $3, now() + interval '7 days')`, [code, id, days]);
    return json(req, { code, days, invite_days: 7 }, 201);
  }
  if (sub === 'members' && arg && req.method === 'DELETE') {
    // "me" = sair da lista; outro id = o dono tirando a pessoa
    const who = arg === 'me' ? user : arg;
    if (who !== user && role !== 'owner') return ownerOnly();
    if (who === user && role === 'owner') return json(req, { error: 'Você criou esta lista. Apague a lista em vez de sair.' }, 400);
    await sql(`delete from list_members where list_id = $1 and user_id = $2`, [id, who]);
    if (who !== user) await sql(`delete from list_invites where list_id = $1`, [id]);
    return json(req, { ok: true });
  }
  return json(req, { error: 'Rota não encontrada.' }, 404);
}

/* ---------- regras do verificador (versões no banco) ---------- */
const LV = new Set(['ok', 'wa', 'no']);
function cleanRules(v) {
  if (!Array.isArray(v) || !v.length || v.length > 200) return null;
  const out = [];
  for (const r of v) {
    if (!r || typeof r.re !== 'string' || !LV.has(r.lv)) return null;
    const re = r.re.slice(0, 2000);
    try { new RegExp(re, 'g'); } catch { return null; }
    out.push({ re, lv: r.lv, k: r.k === 'may' || r.k === 'lac' ? r.k : undefined, t: str(r.t, 120) || 'Termo', d: str(r.d, 400) });
  }
  return out;
}
// semente: versão 1 das regras (as que estavam no código do app) e rótulos de referência
let seeded = false;
async function seed() {
  if (seeded) return;
  const { readFile } = await import('node:fs/promises');
  const s = JSON.parse(await readFile(new URL('./seed.json', import.meta.url), 'utf8'));
  await sql(`insert into rule_versions (rules, note) select $1::jsonb, 'Regras que estavam no código do app (versão inicial)' where not exists (select 1 from rule_versions)`, [JSON.stringify(s.rules)]);
  await sql(`insert into rule_tests (name, text, expected) select x.name, x.text, x.expected from jsonb_to_recordset($1::jsonb) as x(name text, text text, expected text) where not exists (select 1 from rule_tests)`, [JSON.stringify(s.tests)]);
  seeded = true;
}
async function rules(req, url) {
  const path = url.pathname.replace(/\/$/, '');
  await seed();
  if (path === '/rules' && req.method === 'GET') {
    const r = await list(`select version, published_at, rules from rule_versions order by version desc limit 1`, []);
    return json(req, r[0] || { version: 0, rules: [] });
  }
  const user = await userFrom(req);
  if (!(await isAdmin(user))) return json(req, { error: 'Só quem cuida das regras pode fazer isso.' }, 403);
  if (path === '/rules/history' && req.method === 'GET')
    return json(req, { versions: await list(`select version, published_at, note, rules, jsonb_array_length(rules) as n from rule_versions order by version desc limit 30`, []) });
  if (path === '/rules' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const rs = cleanRules(b.rules);
    if (!rs) return json(req, { error: 'Regras inválidas.' }, 400);
    const out = await list(`insert into rule_versions (rules, note, published_by) values ($1::jsonb, $2, $3) returning version, published_at`, [JSON.stringify(rs), str(b.note, 300) || null, user]);
    return json(req, out[0], 201);
  }
  if (path === '/rules/tests' && req.method === 'GET')
    return json(req, { tests: await list(`select id, name, text, expected from rule_tests order by id`, []) });
  if (path === '/rules/tests' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const name = str(b.name, 120), text = str(b.text, 4000);
    if (!name || text.length < 3 || !VERD.has(b.expected)) return json(req, { error: 'Preencha nome, texto e resultado esperado.' }, 400);
    const out = await list(`insert into rule_tests (name, text, expected) values ($1,$2,$3) returning id, name, text, expected`, [name, text, b.expected]);
    return json(req, { test: out[0] }, 201);
  }
  const tid = (path.match(/^\/rules\/tests\/(\d+)$/) || [])[1];
  if (tid && req.method === 'DELETE') {
    await sql(`delete from rule_tests where id = $1`, [Number(tid)]);
    return json(req, { deleted: Number(tid) });
  }
  return json(req, { error: 'Rota não encontrada.' }, 404);
}

/* ---------- avaliações da comunidade ---------- */
const KINDS = new Set(['recipe', 'product']);
// relatos de reação com mais de 2 anos saem do destaque (old_down)
const RDOWN = `count(*) filter (where value = -1 and updated_at > now() - interval '2 years')::int as down,
  count(*) filter (where value = -1 and updated_at <= now() - interval '2 years')::int as old_down,
  (extract(epoch from max(updated_at) filter (where value = -1)) * 1000)::bigint as last_down`;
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
      `select ref, count(*) filter (where value = 1)::int as up, ${RDOWN},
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
    `select ref, count(*) filter (where value = 1)::int as up, ${RDOWN}, max(value) filter (where user_id = $3)::int as mine
     from ratings where kind = $1 and ref = $2 group by ref`, [kind, ref, user]);
  const rt = rows[0] || { ref, up: 0, down: 0, mine: null };
  // receita pública sai de "Em revisão" quando foi conferida pela equipe (curated) ou 2 pessoas dizem
  // que deu certo; qualquer "Não deu certo" volta a receita para revisão
  if (kind === 'recipe') {
    const r = await list(
      `update recipes set reviewed = ((curated or $2 >= 2) and $3 = 0) where id::text = $1 and owner_id is null returning reviewed`,
      [ref, rt.up, rt.down]);
    rt.reviewed = !!(r[0] && r[0].reviewed);
  }
  return json(req, { rating: rt });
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
      if (url.pathname.startsWith('/rules')) return await rules(req, url);
      if (url.pathname.startsWith('/lists')) return await lists(req, url);
      if (url.pathname.replace(/\/$/, '') === '/me') {
        const u = await userFrom(req);
        if (!u) return json(req, { error: 'Entre na sua conta.' }, 401);
        return json(req, { admin: await isAdmin(u) });
      }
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
