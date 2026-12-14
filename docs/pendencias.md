# Pendências

Situação em 12/12/2026. Esta página lista o que ainda falta fazer ou testar.

## As 9 melhorias (dez/2026)

Vereditos renomeados, origem e idade do dado, relato de reação em destaque, regras no banco com testes, receitas conferidas, modo mercado, lista compartilhada com "Pode comer?" e os cortes (favoritos dentro da lista, histórico no Perfil, outras alergias e Apple guardados). Protótipo: https://claude.ai/artifact/Q1jRwVWPbsdHUwBXPZvrRR

- **Falta testar com contas reais**: convite com prazo e entrada numa lista compartilhada entre dois celulares, publicar uma versão de regras pela página `#regras` e o voto que tira receita de "Em revisão". A API foi testada com um banco local (PGlite) e as telas com dados simulados.
- **Idade do dado**: com o limite de 6 meses, muitos produtos da base aberta vão aparecer como "Confira o rótulo". Se ficar demais, o limite está em `LIM` no `index.html`.
- **Rótulos de teste**: os 13 iniciais são exemplos típicos escritos à mão. Vale trocar por rótulos reais pelo botão "Guardar este rótulo como teste das regras", que aparece no resultado para quem cuida das regras.
- **Fechar a folha do resultado no celular**: o cabeçalho ficava por cima do botão de fechar; agora ele some enquanto a folha está aberta.

## PRs juntados à `main` em 12/12/2026

Os PRs #2, #3 e #4 foram juntados à `main`, que agora bate com o site no ar. Os recursos deles já estão nas páginas de [Funcionalidades](funcionalidades.md) e [Arquitetura](arquitetura.md) (rotas e modelo de dados). Abaixo fica só o que ainda falta em cada um.

## Falta nos recursos dos PRs #2, #3 e #4

- **Relatos**: testar o voto com uma conta real.
- **Login com Google**: usa as credenciais compartilhadas do Neon Auth, que servem só para teste. Para produção, criar um cliente OAuth próprio no Google Cloud. Login com Google e sincronização do perfil ainda não foram testados de ponta a ponta.
- **Apple**: desligado (`APPLE_READY=false`) até haver conta Apple Developer paga (Services ID, Team ID, Key ID e chave `.p8`).

## Câmera guiada e envio ao Open Food Facts (PR #6)

- Câmera abre direto com moldura para ingredientes e "ALÉRGICOS"; foto e texto podem ir ao Open Food Facts com consentimento (veja RN17a a RN17d e [Integrações](integracoes.md#contribuição-escrita)).
- **Falta**: criar a conta do app no Open Food Facts, preencher o formulário de uso da API do OFF e configurar `OFF_USER`, `OFF_PASSWORD` e `OFF_CONTACT` na função `api`. Até lá a opção não aparece.
- Ainda não testado de ponta a ponta com uma conta real (o ambiente de desenvolvimento não alcança o OFF).

## Em andamento (sem PR)

- **Rótulos na web para produtos "Sem dados"**: estudo de viabilidade de buscar a lista de ingredientes em sites quando o Open Food Facts não tem.

## Melhorias encontradas ao documentar

- As 9 receitas públicas foram revisadas pela equipe em 14/12/2026 (sem leite e derivados) e saíram de "Em revisão" (`curated = true`, RN24a).
- A rota `POST /saved/clear-checked` existe na API, mas o app não usa: "Tirar os comprados" manda um `PUT` por item.
