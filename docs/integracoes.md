# Integrações

## Open Food Facts

Base aberta de produtos (licença ODbL). Chamada direto do navegador, sem chave.

| Uso | Endereço |
| --- | --- |
| Busca por nome | `https://search.openfoodfacts.org/search?q=...&langs=pt&page_size=24&fields=...` (palavras unidas com `OR`) |
| Busca reserva | `https://br.openfoodfacts.org/cgi/search.pl?search_terms=...&json=1` (se a primeira falhar) |
| Produto por código | `https://world.openfoodfacts.org/api/v2/product/{código}.json?fields=...` |
| Ficha para a pessoa | `https://br.openfoodfacts.org/produto/{código}` |
| Cadastrar produto que não existe | `https://world.openfoodfacts.org/cgi/product.pl?type=search_or_add&code=...` |

Campos pedidos: `code, product_name, product_name_pt, brands, quantity, image_front_small_url, image_front_url, ingredients_text_pt, ingredients_text, allergens_tags, traces_tags, lang, last_modified_t`.

Cuidados: limite próprio de 9 chamadas por minuto (RN33); respostas 429 e 503 viram "A base está ocupada"; os dados são de voluntários e podem estar desatualizados.

### Contribuição (escrita)

Quando o produto está sem ingredientes no Open Food Facts e a pessoa marca "Enviar também ao Open Food Facts", a função `api` (nunca o navegador) envia:

1. `POST {OFF_HOST}/cgi/product_jqm2.pl` com `ingredients_text_pt`, `lang=pt`, `countries=en:brazil` (só em produto novo) e `product_name_pt` (só se o OFF ainda não tiver nome). Nada que já exista no OFF é sobrescrito.
2. `POST {OFF_HOST}/cgi/product_image_upload.pl` com a foto recortada na moldura, `imagefield=ingredients_pt`.

Autenticação com uma conta única do app (`user_id` = nome de usuário, não e-mail), mais `app_name=APLsafe`, `app_version` e `app_uuid` (hash salgado do id da pessoa, para o OFF poder bloquear alguém sem bloquear o app). User-Agent `APLsafe/1.0 (contato)`. Enquanto `OFF_USER` e `OFF_PASSWORD` não estiverem configurados, `GET /health` devolve `off: false` e o app nem mostra a opção.

Para testar sem mexer na base real: criar uma conta em https://world.openfoodfacts.net (contas de produção e de teste são separadas) e configurar `OFF_HOST=https://world.openfoodfacts.net`.

## Neon

Projeto `aplsafe`, região AWS us-east-1.

### Postgres
Tabelas `recipes`, `label_texts` e `saved_products` (veja [Arquitetura](arquitetura.md#modelo-de-dados)). Acessado só pela função, pelo endpoint HTTP de SQL (`https://api.<host>/sql`, cabeçalho `Neon-Connection-String`), com consultas parametrizadas.

### Neon Function `api`
Arquivo `api/index.mjs`. Variáveis de ambiente usadas (injetadas pelo Neon, nada no repositório):

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão com o Postgres |
| `NEON_AUTH_JWKS_URL` | Chaves públicas para conferir o JWT |
| `NEON_AUTH_BASE_URL` | Emissor esperado do JWT |
| `ALLOWED_ORIGINS` | Opcional. Origens aceitas no CORS, separadas por vírgula (padrão `https://aplsafe.netlify.app`) |
| `OFF_USER`, `OFF_PASSWORD` | Segredos. Conta do app no Open Food Facts; sem elas o envio ao OFF fica desligado |
| `OFF_CONTACT` | Opcional. E-mail de contato que vai no User-Agent enviado ao OFF |
| `OFF_HOST` | Opcional. Padrão `https://world.openfoodfacts.org`; use `https://world.openfoodfacts.net` para testes |
| `OFF_UUID_SALT` | Opcional. Sal do `app_uuid` (padrão: a senha do OFF) |

### Neon Auth
Login por e-mail e senha. O navegador fala com ele em `https://aplsafe.netlify.app/auth/*`, que o Netlify repassa ao endpoint do Neon Auth (veja `netlify.toml`). O cliente é `vendor/neon-auth.js` (`createAuthClient`, `signUp.email`, `signIn.email`, `getSession`, `getJWTToken`, `signOut`).

## Netlify

Hospeda os arquivos estáticos e faz o proxy do login. Configuração em `netlify.toml`:

- `publish = "."`: publica a raiz.
- `/auth/*` → Neon Auth, com `status = 200` e `force = true` (proxy, não redirecionamento).
- Cabeçalhos: `.wasm` como `application/wasm`; `sw.js` sem cache; manifest como `application/manifest+json`.

## Bibliotecas no aparelho

Todas servidas pelo próprio site, em `vendor/`:

| Biblioteca | Para quê | Quando carrega |
| --- | --- | --- |
| zxing-wasm (barcode-detector ponyfill) | Ler código de barras onde o navegador não tem `BarcodeDetector` | Na primeira leitura, se preciso |
| tesseract.js 7 + `por.traineddata` | OCR em português | No primeiro uso da foto do rótulo |
| Neon Auth client | Login | No primeiro uso da conta |

## Google Fonts
Fontes Bricolage Grotesque (títulos) e Atkinson Hyperlegible Next (texto). Ficam em cache pelo service worker.
