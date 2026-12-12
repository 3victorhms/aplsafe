# Pendências

Situação em 12/12/2026. Esta página lista o que **não** está na `main`.

## Atenção: o site no ar está à frente da `main`

https://aplsafe.netlify.app já roda o código dos PRs #2 e #3, que ainda estão abertos. O banco do Neon e a função `api` também já têm as tabelas e rotas desses PRs. Quando eles forem juntados, esta documentação precisa ser atualizada (funcionalidades, regras, rotas e modelo de dados).

## PR #2: Opções seguras parecidas, alerta de mudança, cartão de alergia e relatos

Branch `recursos-familia` → `main`. Aberto.

- **Opções seguras parecidas**: em produtos Não seguro ou Atenção, busca produtos do Brasil na mesma categoria do Open Food Facts que o verificador considera seguros.
- **Alerta de mudança nos favoritos**: guarda uma impressão digital dos ingredientes e alérgenos; reconfere até 4 favoritos por dia e avisa se piorou.
- **Cartão de alergia** em português, inglês e espanhol, no Perfil, para imprimir, compartilhar ou mostrar em tela cheia.
- **Relatos da comunidade**: "Fiz e deu certo" / "Não deu certo" nas receitas e "Consumimos sem reação" / "Tivemos reação" nos produtos. Um voto por pessoa por item; exige conta.
- Banco (já aplicado no Neon): tabela `ratings`; colunas `fingerprint` e `alert` em `saved_products`.
- Falta testar o voto com uma conta real.

## PR #3: Transições fluidas, login em página própria e perfil no Neon

Branch `claude/project-thread-dpd8qj` → `recursos-familia` (depende do PR #2). Aberto.

- Tokens de design, transições entre páginas (View Transitions) e indicador de aba deslizante.
- Página de login própria (`#entrar`) com **Google**, **Apple** e e-mail.
- Perfil e últimas consultas sincronizados com a conta: tabelas `profiles` e `history`, rotas `GET/PUT /profile` e `PUT/DELETE /history` (já publicadas).
- Pendências do próprio PR:
  - Google usa as credenciais compartilhadas do Neon Auth, que servem só para teste. Para produção, criar um cliente OAuth próprio no Google Cloud.
  - **Apple** está desligado (`APPLE_READY=false`) até haver conta Apple Developer paga (Services ID, Team ID, Key ID e chave `.p8`).
  - Login com Google e sincronização do perfil ainda não foram testados de ponta a ponta.

## Modelo de dados depois dos PRs #2 e #3

```mermaid
erDiagram
  USUARIO_NEON_AUTH ||--o{ SAVED_PRODUCTS : salva
  USUARIO_NEON_AUTH ||--o| PROFILES : tem
  USUARIO_NEON_AUTH ||--o{ HISTORY : consulta
  USUARIO_NEON_AUTH ||--o{ RATINGS : avalia
  SAVED_PRODUCTS {
    text fingerprint "novo, até 64"
    text alert "novo, até 300"
  }
  PROFILES {
    text user_id PK
    text allergic_name "até 80"
    boolean may_contain_unsafe "padrão false"
    boolean lactose_unsafe "padrão true"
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

## Em andamento (sem PR)

- **Outras alergias**: protótipo aguardando aprovação. A decisão registrada até agora é manter o app focado só em APLV.
- **Rótulos na web para produtos "Sem dados"**: estudo de viabilidade de buscar a lista de ingredientes em sites quando o Open Food Facts não tem.

## Melhorias encontradas ao documentar

- As 9 receitas públicas do banco estão com `reviewed = false`, então todas aparecem como "Em revisão". Falta revisar e marcar.
- A rota `POST /saved/clear-checked` existe na API, mas o app não usa: "Tirar os comprados" manda um `PUT` por item.
- No design system, a variável `--line2` em `:root` aponta para si mesma e fica sem valor (sugestão: `#544a41`). O erro está no código do PR #3, ainda não corrigido.
- Não há testes automatizados do verificador. Uma lista de rótulos reais com o veredito esperado protegeria as regras contra regressões.
- O histórico de consultas fica só no aparelho na `main` (o PR #3 sincroniza).
