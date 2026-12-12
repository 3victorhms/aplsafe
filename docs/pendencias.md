# Pendências

Situação em 12/12/2026. Esta página lista o que ainda falta fazer ou testar.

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

- As 9 receitas públicas do banco estão com `reviewed = false`, então todas aparecem como "Em revisão". Falta revisar e marcar.
- A rota `POST /saved/clear-checked` existe na API, mas o app não usa: "Tirar os comprados" manda um `PUT` por item.
- No design system, a variável `--line2` em `:root` aponta para si mesma e fica sem valor (sugestão: `#544a41`). Ainda não corrigido.
- Não há testes automatizados do verificador. Uma lista de rótulos reais com o veredito esperado protegeria as regras contra regressões.
