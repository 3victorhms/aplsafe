# APLsafe

App web (instalável) que confere se um produto é seguro para quem tem APLV (alergia à proteína do leite de vaca) e reúne receitas sem leite.

Site: https://aplsafe.netlify.app

Documentação completa (regras de negócio, funcionalidades, arquitetura e diagramas): [docs/](docs/README.md).

## O que faz

- **Busca por nome** no [Open Food Facts](https://br.openfoodfacts.org) e **código de barras** (câmera, números digitados ou foto).
- **Verificador de rótulo**: destaca ingredientes com leite (caseína, soro de leite, lactose, “pode conter”…) e dá um veredito: Seguro, Atenção, Não seguro ou Sem dados.
- **Foto do rótulo (OCR)**: quando a base não tem os ingredientes, a pessoa fotografa a lista, o texto é lido no próprio aparelho ([tesseract.js](https://github.com/naptha/tesseract.js), português), revisado e, com conta, compartilhado para quem buscar o mesmo produto depois.
- **Opções seguras parecidas**: quando um produto dá Não seguro ou Atenção, o app procura na mesma categoria do Open Food Facts produtos que o verificador considera seguros.
- **Alerta de mudança**: o app reconfere os favoritos uma vez por dia e avisa na tela inicial quando um deles muda os ingredientes ou ganha “pode conter leite”.
- **Cartão de alergia** para restaurante e escola, em português, inglês ou espanhol, para mostrar, imprimir ou compartilhar.
- **Relatos da comunidade**: “deu certo” nas receitas e “consumimos sem reação / tivemos reação” nos produtos (com conta).
- **Favoritos e lista de compras** dos produtos verificados. Ficam no aparelho e, com conta, sincronizam entre aparelhos.
- **Receitas sem leite** (banco próprio, revisado) e **receitas privadas** de cada usuário.
- **PWA**: instala na tela inicial (ícone de vaca com X) e abre sem internet, com receitas, salvos e produtos já abertos.
- Layouts diferentes para celular (barra inferior), tablet (trilho lateral) e computador (menu no topo, três colunas).

## Estrutura

| Caminho | O que é |
| --- | --- |
| `index.html` | O app inteiro (HTML, CSS e JS, sem build) |
| `sw.js`, `manifest.webmanifest`, `icons/` | App instalável e uso offline |
| `vendor/` | Bibliotecas servidas pelo próprio site: leitor de código de barras (zxing-wasm), cliente de login (Neon Auth) e OCR (tesseract.js + dados de português) |
| `api/index.mjs` | API (Neon Function): receitas, textos de rótulo e produtos salvos |
| `netlify.toml` | Publicação, proxy do login em `/auth/*` e cabeçalhos |

## Infra

- **Front-end**: Netlify, publicando a raiz do repositório (a pasta `api/` não é usada pelo site).
- **Banco**: Neon Postgres. Tabelas `recipes`, `label_texts`, `saved_products`, `ratings`, `profiles` (nome, rigor, outras alergias e recado do cartão de alergia; a coluna `other_allergens` vem de `alter table profiles add column if not exists other_allergens text[] not null default '{}'`) e `history` (últimas consultas).
- **Login**: página própria (`#entrar`) com Neon Auth: Google, Apple (desligado até haver credenciais Apple, ver `APPLE_READY` no `index.html`) e e-mail e senha, servido pelo próprio domínio via proxy `/auth/*`.
- **API**: Neon Function `api`, sem dependências. Usa o `DATABASE_URL` e as variáveis do Neon Auth que o Neon injeta; nenhum segredo fica no repositório.

### Rotas da API

| Rota | Login | O que faz |
| --- | --- | --- |
| `GET /recipes` | opcional | Receitas públicas (e as privadas de quem está logado) |
| `POST/PUT/DELETE /recipes/:id` | sim | Receitas privadas do próprio usuário |
| `GET /labels/:code` | não | Último texto de ingredientes enviado por usuários para o código |
| `POST /labels` | sim | Envia ou corrige o texto lido da foto (até 40 por dia) |
| `GET /saved` | sim | Favoritos e lista de compras |
| `PUT /saved/:code` | sim | Cria, atualiza ou (sem favorito e sem lista) apaga um produto salvo |
| `GET /ratings?kind=recipe` | opcional | Totais de avaliações de todas as receitas (e o voto de quem está logado) |
| `GET /ratings?kind=product&ref=CODE` | opcional | Relatos de um produto |
| `PUT /ratings` | sim | Vota `{kind, ref, value: 1, -1 ou 0}` |
| `GET /profile` | sim | Perfil e últimas consultas da conta |
| `PUT /profile` | sim | Salva `{name, may, lac, card_note}` |
| `PUT /history` | sim | Troca as últimas consultas `{items: [{ref, name, lv, at}]}` (até 20) |
| `DELETE /history` | sim | Apaga as últimas consultas |

## Rodar localmente

Qualquer servidor estático serve, por exemplo `python3 -m http.server 8000`. A busca no Open Food Facts funciona direto do navegador; login e API apontam para a produção.

## Aviso

O APLsafe ajuda a ler rótulos, mas não substitui o rótulo da embalagem nem a orientação médica. A base do Open Food Facts e os textos enviados por usuários podem estar incompletos ou desatualizados.

Dados de produtos: Open Food Facts, licença ODbL.
