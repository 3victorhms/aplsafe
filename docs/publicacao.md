# Como rodar e publicar

## Rodar localmente

Não há build nem dependências. Qualquer servidor estático serve:

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

- A busca no Open Food Facts funciona do navegador.
- A API aponta para a produção. O login não funciona em `localhost`, porque `/auth/*` só existe no Netlify.
- Câmera, service worker e instalação exigem HTTPS ou `localhost`.

## Publicar o site (Netlify)

O site é o conteúdo da raiz do repositório, **sem** a pasta `api/` e sem `.git`.

1. Copie o repositório para uma pasta temporária, sem `api/` e `.git`.
2. Se mudou `sw.js` ou qualquer arquivo de `vendor/` ou `icons/`, suba a constante `VERSION` em `sw.js` (por exemplo `aplsafe-v2` → `aplsafe-v3`). Sem isso, quem já instalou continua com os arquivos antigos em cache.
3. Publique a pasta em produção. Com a CLI do Netlify:
   ```bash
   npx netlify-cli deploy --prod --dir <pasta> --site <id do site>
   ```
   Até aqui as publicações foram feitas pelo conector do Netlify no Claude, que gera um comando equivalente com um token temporário.
4. Abra https://aplsafe.netlify.app e confira busca, código de barras, login e o resultado de um produto.

Até aqui o site foi publicado manualmente, a partir de uma pasta, e não pelo GitHub. Por isso o que está no ar pode estar à frente da `main` (hoje está: veja [Pendências](pendencias.md)).

## Publicar a API (Neon Function)

1. Edite `api/index.mjs`. A função não tem dependências. O deploy é um zip com `index.mjs` e `seed.json` (versão 1 das regras e rótulos de teste).
2. Publique na função `api` do projeto Neon `aplsafe` (pelo console do Neon ou pelo conector do Neon, com o arquivo compactado).
3. Mudanças de banco: aplique o SQL no Neon antes de publicar a função que depende dele.
4. Teste: `curl https://br-small-bread-avcaszm4-api.compute.c-11.us-east-1.aws.neon.tech/health` deve responder `{"ok":true}`.

## Checklist antes de publicar

- [ ] Nada de segredo no repositório (ele é público).
- [ ] `VERSION` do `sw.js` subiu se o cache precisa mudar.
- [ ] Testado em largura de celular (390 px), tablet (820 px) e PC (1440 px).
- [ ] Produto com leite, sem leite, "pode conter" e sem ingredientes conferidos.
- [ ] Se a API mudou: rota nova testada sem login (deve dar 401 quando exige conta).
