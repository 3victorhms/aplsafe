# Arquitetura

## Resumo

- **Front-end**: um único `index.html` (HTML, CSS e JavaScript, sem build e sem framework), servido pelo Netlify. Todo o verificador roda no navegador.
- **Dados de produtos**: Open Food Facts, chamado direto do navegador.
- **API própria**: uma Neon Function (`api/index.mjs`), sem dependências, que fala com o Postgres pelo endpoint HTTP de SQL do Neon.
- **Banco**: Neon Postgres.
- **Login**: Neon Auth, acessado pelo mesmo domínio do site (proxy `/auth/*` no Netlify).
- **No aparelho**: service worker (cache), `localStorage` (dados), leitor de código de barras (zxing-wasm) e OCR (tesseract.js).

## Componentes

```mermaid
flowchart LR
  subgraph Aparelho["Aparelho (navegador / PWA)"]
    UI["index.html<br/>telas + verificador"]
    LS[("localStorage<br/>perfil, histórico, salvos,<br/>cache de produtos, rótulos e receitas")]
    SW["sw.js<br/>service worker"]
    BC["Leitor de código<br/>BarcodeDetector ou zxing-wasm"]
    OCR["OCR<br/>tesseract.js + por.traineddata"]
    AC["Cliente de login<br/>vendor/neon-auth.js"]
    UI --- LS
    UI --> BC
    UI --> OCR
    UI --> AC
    SW -. cache .- UI
  end

  subgraph Netlify
    ST["Arquivos estáticos<br/>index.html, sw.js, vendor/, icons/"]
    PX["Proxy /auth/*"]
  end

  subgraph Neon
    NA["Neon Auth<br/>e-mail e senha, JWKS"]
    FN["Neon Function api<br/>api/index.mjs"]
    DB[("Postgres<br/>recipes, label_texts,<br/>saved_products")]
  end

  OFF["Open Food Facts<br/>search.openfoodfacts.org<br/>world.openfoodfacts.org"]
  GF["Google Fonts"]

  UI -->|HTTPS| ST
  AC -->|/auth/*| PX --> NA
  UI -->|"fetch + Bearer JWT"| FN
  FN -->|SQL via HTTP| DB
  FN -->|chaves públicas| NA
  UI -->|busca e produto| OFF
  UI --> GF
```

### Arquivos

| Caminho | Papel |
| --- | --- |
| `index.html` | O app inteiro. O JavaScript é dividido em blocos comentados: verificador, Open Food Facts, produtos, colar rótulo, scanner, salvos, OCR, sem internet/instalação, API/conta/receitas, início, perfil e navegação |
| `sw.js` | Service worker. A constante `VERSION` nomeia o cache |
| `manifest.webmanifest`, `icons/` | Dados do app instalável |
| `vendor/barcode-ponyfill.js`, `vendor/zxing_reader.wasm` | Leitor de código de barras para navegadores sem `BarcodeDetector` |
| `vendor/neon-auth.js` | Cliente do Neon Auth empacotado (carregado só quando precisa) |
| `vendor/ocr/` | tesseract.js 7, motores wasm e dicionário de português (carregados só no primeiro uso) |
| `api/index.mjs` | API (Neon Function). Não é usada pelo Netlify |
| `netlify.toml` | Pasta publicada, proxy de `/auth/*` e cabeçalhos |

### Estado no aparelho (`localStorage`, prefixo `aplsafe-`)

| Chave | Conteúdo |
| --- | --- |
| `perfil` | Nome e rigor (`may`, `lac`) |
| `hist` | 8 últimas consultas |
| `txt` | Último texto colado |
| `pcache` | 40 últimos produtos do Open Food Facts |
| `lcache` | 40 últimos rótulos enviados por usuários |
| `saved`, `saved-del` | Salvos e remoções ainda não enviadas |
| `rec-cache` | Última lista de receitas da API |
| `auth`, `me` | Se há sessão e e-mail/nome (para abrir sem internet) |

## Fluxo de verificação de um produto

```mermaid
flowchart TD
  A([Pessoa busca por nome, escaneia<br/>ou digita o código]) --> B{Por nome?}
  B -- sim --> C[search.openfoodfacts.org<br/>reserva: br.openfoodfacts.org]
  C --> D[Lista com veredito de cada resultado]
  D --> E[Pessoa escolhe um produto]
  B -- não --> E
  E --> F[world.openfoodfacts.org<br/>/api/v2/product/código]
  F --> G{Base tem ingredientes?}
  G -- sim --> K
  G -- não --> H[API: GET /labels/código]
  H --> I{Algum usuário enviou o texto?}
  I -- sim --> K
  I -- não --> J[Sem rótulo na base<br/>oferece foto, colar rótulo<br/>ou completar no OFF]
  J -. foto .-> O[OCR no aparelho] --> P[Pessoa revisa o texto]
  P --> Q{Tem conta e quer compartilhar?}
  Q -- sim --> R[API: POST /labels] --> K
  Q -- não --> K
  K[analyze: normaliza o texto<br/>e aplica as regras em ordem] --> L[Soma marcações da base<br/>allergens_tags e traces_tags]
  L --> M[Aplica o rigor do Perfil]
  M --> N([Veredito: o pior achado vence<br/>Sem leite no rótulo, Confira o rótulo,<br/>Tem leite ou Sem rótulo na base<br/>depois: idade do dado e relatos])
```

### Dentro do verificador

```mermaid
sequenceDiagram
  participant T as Texto do rótulo
  participant N as norm()
  participant R as Regras R[] (em ordem)
  participant W as worst()
  T->>N: tira acentos e põe em minúsculas
  loop para cada regra
    N->>R: procura a expressão
    R-->>N: achado + trecho "apagado" do texto
  end
  R->>W: lista de achados com nível (ajustado pelo rigor)
  W-->>T: no se houver algum "no", senão wa, senão ok
```

## Login e chamadas à API

```mermaid
sequenceDiagram
  participant U as App (navegador)
  participant P as Netlify /auth/*
  participant A as Neon Auth
  participant F as Neon Function api
  participant D as Postgres
  U->>P: signIn.email / signUp.email
  P->>A: repassa (mesmo domínio, cookies funcionam no Safari)
  A-->>U: sessão (cookie)
  U->>P: getJWTToken()
  P->>A: repassa
  A-->>U: JWT
  U->>F: GET /saved  (Authorization: Bearer JWT)
  F->>A: JWKS (cache de 1 hora)
  F->>F: confere assinatura, validade e emissor
  F->>D: select ... where user_id = sub
  D-->>F: linhas
  F-->>U: JSON
```

## Sincronização dos salvos

```mermaid
flowchart TD
  A([Entrou na conta ou voltou a internet]) --> B[Envia remoções pendentes<br/>PUT /saved/código sem favorito e sem lista]
  B --> C[GET /saved]
  C --> D{Para cada item do aparelho:<br/>mais novo que o do servidor<br/>ou não existe lá?}
  D -- sim --> E[Fica a versão do aparelho<br/>e envia PUT /saved/código]
  D -- não --> F[Fica a versão do servidor]
  E --> G([Salva no aparelho e redesenha])
  F --> G
```

## Modelo de dados

Tabelas usadas pela `main` (inclui os PRs #2, #3, #4 e #6). `user_id`/`owner_id` é o `sub` do token do Neon Auth (texto).

```mermaid
erDiagram
  USUARIO_NEON_AUTH ||--o{ RECIPES : "é dono de (privadas)"
  USUARIO_NEON_AUTH ||--o{ LABEL_TEXTS : envia
  USUARIO_NEON_AUTH ||--o{ SAVED_PRODUCTS : salva
  USUARIO_NEON_AUTH ||--o| PROFILES : tem
  USUARIO_NEON_AUTH ||--o{ HISTORY : consulta
  USUARIO_NEON_AUTH ||--o{ RATINGS : avalia

  RECIPES {
    bigint id PK
    text slug UK "receitas da coletânea"
    text owner_id "nulo = pública"
    text title "1 a 160"
    text category "doce, salgado, cafe"
    text time_text
    text yield_text
    jsonb ingredients "array"
    jsonb steps "array"
    text tip
    boolean reviewed "privada sempre false"
    boolean curated "revisada pela equipe"
    timestamptz created_at
    timestamptz updated_at
  }
  LABEL_TEXTS {
    bigint id PK
    text code "8 a 14 dígitos"
    text user_id
    text product_name "até 200"
    text ingredients_text "3 a 4000"
    text photo "JPEG em base64, opcional"
    text off_status "sent, error"
    timestamptz off_at
    timestamptz created_at
    timestamptz updated_at
  }
  SAVED_PRODUCTS {
    text user_id PK
    text code PK "8 a 14 dígitos"
    text name
    text brand
    text image "URL do OFF"
    text verdict "ok, wa, no, nd"
    boolean favorite
    boolean in_list
    boolean checked
    text fingerprint "até 64"
    text alert "até 300"
    timestamptz updated_at
  }
  PROFILES {
    text user_id PK
    text allergic_name "até 80"
    boolean may_contain_unsafe "padrão false"
    boolean lactose_unsafe "padrão true"
    text_array other_allergens "trigo, ovo, soja..."
    text card_note "até 400"
    timestamptz updated_at
  }
  HISTORY {
    text user_id PK
    text ref PK "até 40"
    text name PK "até 200"
    text verdict "ok, wa, no, nd"
    timestamptz checked_at
  }
  RATINGS {
    text user_id PK
    text kind PK "recipe ou product"
    text ref PK "até 40"
    smallint value "1 ou -1"
    timestamptz created_at
    timestamptz updated_at
  }
```

Restrições e índices importantes:

- `recipes`: `check (owner_id is null or reviewed = false)`; índice parcial `(owner_id, updated_at desc) where owner_id is not null`.
- `label_texts`: `unique (code, user_id)`; índices `(code, updated_at desc)` e `(user_id, updated_at desc)`.
- `saved_products`: chave `(user_id, code)`; `check (favorite or in_list)`.

O produto em si não é guardado no banco: ele vem sempre do Open Food Facts.

### Tabelas novas (dez/2026, `api/sql/2026-12-melhorias.sql`)

- `admins (user_id)`: quem pode editar as regras.
- `rule_versions (version serial, rules jsonb, note, published_by, published_at)`: cada publicação é uma linha nova.
- `rule_tests (id, name, text, expected)`: rótulos de referência, com o veredito esperado no perfil padrão.
- `shares` e `share_invites`: da primeira versão da lista compartilhada; não são mais usadas (ver abaixo).
- `saved_products.added_by`: primeiro nome de quem pôs o item.

### Listas de compras (dez/2026, `api/sql/2026-12-listas.sql`)

- `shopping_lists (id, owner_id, name, created_at, updated_at)`: cada pessoa pode ter até 20 listas.
- `list_items (list_id, code, name, brand, image, verdict, checked, added_by, updated_at)`: até 300 por lista. `verdict` é calculado com o rigor de quem criou a lista.
- `list_members (list_id, user_id, expires_at, added_at)`: quem entrou por convite; `expires_at` nulo = sem prazo.
- `list_invites (code pk, list_id, access_days 1/7/30 ou nulo, expires_at)`: o convite vale 7 dias; `access_days` é o prazo do acesso de quem entrar.

## Rotas da API

Base: `https://br-small-bread-avcaszm4-api.compute.c-11.us-east-1.aws.neon.tech`

| Método e rota | Login | Resposta |
| --- | --- | --- |
| `GET /` ou `/health` | não | `{ ok: true, off }` (`off` = envio ao Open Food Facts configurado) |
| `GET /recipes` | opcional | `{ recipes, signedIn }`: públicas e, com login, as privadas da pessoa |
| `POST /recipes` | sim | Cria receita privada (201) |
| `PUT /recipes/:id` | sim | Edita receita privada da própria pessoa |
| `DELETE /recipes/:id` | sim | Apaga receita privada da própria pessoa |
| `GET /labels/:code` | não | `{ label }`: texto mais recente e `sources` (quantas pessoas enviaram) |
| `POST /labels` | sim | Envia ou substitui o texto da pessoa para o código, com `photo` (JPEG base64) e `send_off` opcionais (201 com `off.status`: skipped, sent, error, not_configured; 429 acima de 40/dia) |
| `GET /saved` | sim | `{ items }` |
| `PUT /saved/:code` | sim | Cria ou atualiza; sem favorito e sem lista, apaga |
| `POST /saved/clear-checked` | sim | Tira da lista os comprados (existe na API; o app hoje faz isso item a item com `PUT`) |
| `GET /ratings?kind=recipe` | opcional | Totais de todas as receitas e, com login, o voto da pessoa |
| `GET /ratings?kind=product&ref=X` | opcional | Totais de um produto e, com login, o voto da pessoa |
| `PUT /ratings` | sim | `{kind, ref, value: 1, -1 ou 0}`; 0 apaga o voto |
| `GET /profile` | sim | Perfil (nome, rigor, outras alergias, recado do cartão) e as 20 últimas consultas |
| `PUT /profile` | sim | Salva o perfil `{name, may, lac, other, card_note}` |
| `PUT /history` | sim | Troca as últimas consultas `{items: [{ref, name, lv, at}]}` (até 20) |
| `DELETE /history` | sim | Apaga as últimas consultas |
| `GET /me` | sim | `{ admin }` |
| `GET /rules` | não | Última versão das regras `{ version, published_at, rules: [{re, lv, k?, t, d}] }`. Na primeira chamada grava a versão 1 e os rótulos de teste de `api/seed.json` se as tabelas estiverem vazias |
| `GET /rules/history` | admin | Últimas 30 versões, com as regras |
| `POST /rules` | admin | Publica nova versão `{ rules, note }` (201) |
| `GET /rules/tests` | admin | Rótulos de referência |
| `POST /rules/tests` | admin | `{ name, text, expected }` (201) |
| `DELETE /rules/tests/:id` | admin | Apaga um rótulo de teste |
| `GET /lists` | sim | Listas da pessoa e as que ela entrou (no prazo), com itens, pessoas (`members`), rigor do dono (`may`, `lac`, `for_name`) e `my_expires`. Na primeira chamada cria "Lista de compras" e traz os itens antigos (`saved_products.in_list`) |
| `POST /lists` | sim | `{ name }` cria lista (201) |
| `PUT /lists/:id` | dono | `{ name }` renomeia |
| `DELETE /lists/:id` | dono | Apaga a lista |
| `PUT /lists/:id/items/:code` | sim | Põe ou atualiza item `{ name, brand, image, verdict, checked, added_by }` |
| `DELETE /lists/:id/items/:code` | sim | Tira item |
| `POST /lists/:id/clear-checked` | sim | Tira os comprados |
| `POST /lists/:id/invite` | dono | `{ days: 1, 7, 30 ou null }` → `{ code, days }` (201). Apaga o convite anterior da lista |
| `POST /lists/join` | sim | `{ code }` → `{ id, lists }` |
| `DELETE /lists/:id/members/:uid` | sim | Dono tira a pessoa (e apaga o convite aberto); `me` = sair da lista |

`/saved` (Já compramos) e `/profile` são sempre da própria pessoa. `/ratings?kind=product` devolve também `old_down` (reações com mais de 2 anos, fora de `down`) e `last_down` (ms). `PUT /ratings` de receita devolve `reviewed`.

Erros: `400` validação, `401` sem login, `404` rota ou receita não encontrada, `405` método, `429` limite, `500` erro genérico. Corpo sempre `{ error: "mensagem em português" }`.

## Decisões de arquitetura

| Decisão | Motivo |
| --- | --- |
| Um único `index.html`, sem build | Simples de publicar e de manter; carrega rápido no celular |
| Verificador no navegador | Funciona sem internet e sem conta; nada de ingrediente precisa passar pelo servidor |
| Open Food Facts direto do navegador | A API do OFF aceita chamadas do navegador; evita um servidor intermediário |
| OCR no aparelho (tesseract.js) | Grátis e privado. O AI Gateway do Neon exigiria créditos |
| Login pelo mesmo domínio (`/auth/*`) | Cookies de terceiros são bloqueados no Safari/iPhone |
| API sem dependências, SQL por HTTP e JWT por WebCrypto | Deploy da Neon Function como um único arquivo |
| Salvos primeiro no aparelho | Funciona sem conta e sem internet; a conta só sincroniza |

## Temas claro e escuro

As cores ficam em tokens CSS no `:root` de `index.html` (tema escuro). O tema claro redefine os mesmos tokens em `:root[data-theme=light]`, então nenhuma regra de componente precisa saber o tema. Um script no `<head>` lê a escolha (`aplsafe-theme`: `auto`, `light` ou `dark`) e põe `data-theme` no `<html>` antes da pintura; no automático ele segue `prefers-color-scheme` e muda junto com o sistema.

Tokens principais do tema claro: fundo `#f8f3ed`, superfícies `#ffffff`/`#f1e9e0`/`#e8ddd1`, texto `#231b15`, texto secundário `#665a4f`, laranja `#a9521a` (botões com texto branco, 5,4:1; 4,9:1 sobre o fundo), links `#9a4512`. Vereditos: Sem leite `#1d7342` sobre `#e2f2e7`, Confira `#855a00` sobre `#faefd2`, Tem leite `#b02a20` sobre `#fbe5e1` (todos acima de 5:1). As telas de câmera continuam escuras nos dois temas.

Ao criar uma cor nova, crie um token nos dois blocos em vez de escrever o hexadecimal na regra.
