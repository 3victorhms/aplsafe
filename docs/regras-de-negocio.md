# Regras de negócio

## 1. Vereditos

| Código | Nome | Quando |
| --- | --- | --- |
| `ok` | Sem leite no rótulo | Há lista de ingredientes recente o bastante e nenhum termo de leite foi encontrado (ou só falsos alarmes) |
| `wa` | Confira o rótulo | Nenhum leite declarado, mas há ponto a conferir, ou o dado é antigo demais (RN02a) |
| `no` | Tem leite | Há leite, derivado de leite ou declaração "contém leite" |
| `nd` | Sem rótulo na base | Não há lista de ingredientes para avaliar |

Até dez/2026 os nomes eram Seguro, Atenção, Não seguro e Sem dados. O app só sabe o que o rótulo diz, por isso não usa mais "seguro". Os códigos não mudaram. Cada veredito tem sempre palavra, ícone e cor, nunca só a cor.

**RN01. O pior vence.** O veredito do produto é o mais grave entre todos os achados: Tem leite > Confira o rótulo > Sem leite no rótulo.

**RN02. Sem texto não há "Sem leite no rótulo".** Sem lista de ingredientes o resultado é Sem rótulo na base, a não ser que a base marque leite como alérgeno (aí é Tem leite).

**RN02a. Dado antigo não dá o veredito mais forte.** Cada resultado mostra a fonte do texto e a idade dele. "Sem leite no rótulo" só vale até esta idade; depois cai para "Confira o rótulo", com o aviso "Dado antigo para garantir":

| Fonte | Idade máxima | Idade medida por |
| --- | --- | --- |
| Rótulo colado | sempre vale | é de agora |
| Foto sua do rótulo | 12 meses | `label_texts.updated_at` |
| Foto de outra pessoa | 6 meses | `label_texts.updated_at` |
| Base aberta (Open Food Facts) | 6 meses | `last_modified_t` do produto |

"Tem leite" nunca é rebaixado: achar leite já basta. As opções parecidas (F11a) usam o veredito do rótulo sem a idade, e mostram o veredito com a idade em cada item.

**RN02b. Relato de reação vem primeiro.** Se alguém marcou "Tivemos reação" nos últimos 2 anos, o resultado abre com "Houve reação", acima do veredito, mesmo quando o rótulo não lista leite. Relatos mais antigos ficam só na contagem. O veredito do rótulo não muda: o aviso fica em cima dele.

## 2. Como o texto é lido

A tabela abaixo é a versão 1 das regras. A versão em uso fica no banco e pode mudar sem publicar o app (RN04a).

**RN03. Normalização.** O texto é comparado sem acentos e em minúsculas ("Caseína" = "caseina").

**RN04a. Regras no banco.** A lista de termos fica na tabela `rule_versions`, com versão. O app baixa a última versão publicada (`GET /rules`) ao abrir, guarda no aparelho e mostra o número no resultado ("Regras v2"). Sem internet, usa a última guardada; sem nenhuma, usa a lista embutida no `index.html` (igual à versão 1).
**RN04b. Testes antes de publicar.** Na página de regras, toda edição roda contra os rótulos de referência (`rule_tests`), com o perfil padrão ("pode conter" = Confira o rótulo, lactose = Tem leite). A tela mostra os que mudariam de resultado e os que falham. Só dá para publicar com todos passando.
**RN04c. Quem edita.** Só contas na tabela `admins`. Publicar cria uma versão nova; nada é sobrescrito. "Voltar para esta" publica de novo as regras de uma versão antiga.
**RN04d. Termo novo.** Palavras separadas por vírgula viram uma regra que procura cada uma como palavra inteira, sem acento. Termos "Não é leite" vão para o topo da lista (são apagados antes); os de leite entram antes da regra genérica "Leite".

**RN04. Falsos alarmes primeiro.** As regras rodam numa ordem fixa. Os termos inofensivos são reconhecidos primeiro e "apagados" do texto, para não serem confundidos com leite depois. Exemplo: em "leite de coco", "leite" não dispara a regra de leite.

**RN05. Tabela de termos** (na ordem em que são avaliados):

| Grupo | Exemplos | Veredito |
| --- | --- | --- |
| Declaração "não contém leite" | "não contém leite", "não contém lactose", "não contém leite e derivados" | Não é leite |
| Leite vegetal | leite/bebida/creme de coco, amêndoas, aveia, arroz, soja, castanha, caju, amendoim, ervilha; *coconut/oat/almond/soy/rice milk* | Não é leite |
| "Manteiga" vegetal | manteiga de cacau, amendoim, karité, castanha; *cocoa/peanut/shea butter* | Não é leite |
| Lactato | lactato (de cálcio, sódio, potássio, magnésio), lactilato | Não é leite |
| "Pode conter leite" | "pode conter ... leite/lácteos/derivados de leite" | Confira o rótulo (*) |
| Traços de leite | "traços de leite", *may contain ... milk* | Confira o rótulo (*) |
| "Zero lactose" | zero lactose, sem lactose, *lactose free*, baixo teor de lactose, 0% lactose | Confira o rótulo |
| Declara conter leite | "(alérgicos:) contém ... leite/lácteos" | Tem leite |
| Soro de leite | soro de leite (em pó, concentrado, desmineralizado), permeado de soro, whey, soro lácteo, *suero de leche* | Tem leite |
| Caseinato | caseinato (de sódio, cálcio, potássio, magnésio), *caseinate* | Tem leite |
| Caseína | caseína (hidrolisada, micelar), paracaseína, *casein* | Tem leite |
| Lactoalbumina | (alfa/beta-)lactoalbumina, *lactalbumin* | Tem leite |
| Lactoglobulina | (beta-)lactoglobulina, *lactoglobulin* | Tem leite |
| Lactoferrina | lactoferrina | Tem leite |
| Derivado lácteo | proteína/sólidos/gordura/composto/fermento/cultura/creme/base/farinha de leite ou láctea | Tem leite |
| Lactose | lactose | Tem leite (**) |
| Manteiga ou ghee | manteiga (clarificada, desidratada), gordura de manteiga, ghee, *butter, buttermilk, butterfat, mantequilla* | Tem leite |
| Laticínio | creme de leite, nata, chantilly, doce de leite, leite condensado, requeijão, coalhada, iogurte, kefir, ricota, queijo, cream cheese, muçarela, parmesão, *cheese, yogurt, queso* | Tem leite |
| Leite | leite (em pó, integral, desnatado, de vaca, UHT, fermentado...), *milk, milk powder, milk solids, leche* | Tem leite |
| Margarina | margarina, creme vegetal | Confira o rótulo |
| Aroma lácteo | aroma/sabor (natural, artificial) de manteiga, queijo, leite, creme, iogurte | Confira o rótulo |
| Chocolate | chocolate, chocolate ao leite, achocolatado, cobertura sabor chocolate | Confira o rótulo |

(*) Vira **Tem leite** se o Perfil tiver "Tratar 'pode conter leite' como 'Tem leite'" ligado.
(**) Vira **Confira o rótulo** se o Perfil tiver "Tratar lactose como 'Tem leite'" desligado.

**RN06. Dados da base também contam.** Além do texto, o app lê as marcações do Open Food Facts:
- `allergens_tags` contém `en:milk` → achado "Base marca leite como alérgeno", Tem leite.
- `traces_tags` contém `en:milk` → achado "Base indica traços de leite", Confira o rótulo (Tem leite com o rigor de "pode conter" ligado).

**RN07. Aviso de declaração ausente.** Se o texto não tem "alérgicos", "contém", "pode conter", *allergen* ou *may contain*, aparece o aviso "Sem a declaração de alérgenos", sem mudar o veredito.

**RN08. Idioma.** Se o texto em português não existe e o produto está marcado com outro idioma, aparece o aviso "Ingredientes em outro idioma".

**RN09. Fonte do texto, em ordem de preferência:** ingredientes em português da base → ingredientes em qualquer idioma da base → último texto enviado por usuários do APLsafe para o mesmo código.

## 3. Rigor do Perfil

**RN10.** Padrões: "pode conter" = Confira o rótulo; lactose = Tem leite. A mudança vale para buscas, resultados abertos, histórico e receitas, na hora. As preferências ficam no aparelho.

## 4. Rótulos enviados por usuários (OCR)

**RN11.** Ler a foto não exige conta. Compartilhar o texto exige conta.
**RN12.** Um texto por pessoa por código de barras. Enviar de novo substitui o texto anterior dessa pessoa ("Corrigir com nova foto").
**RN13.** Quem busca vê o texto mais recente entre todos os enviados para o código, com a data e a indicação de quantas pessoas enviaram.
**RN14.** Limite de 40 envios por pessoa em 24 horas.
**RN15.** Código de 8 a 14 dígitos; texto entre 3 e 4.000 caracteres; nome do produto até 200.
**RN16.** O texto enviado só é usado quando a base do Open Food Facts não tem ingredientes. Ele sempre vem com o aviso "foram lidos de uma foto e podem ter erros".
**RN17a.** Câmera guiada: ao tocar em "Fotografar o rótulo" a câmera abre direto, com uma moldura para a lista de ingredientes e a frase "ALÉRGICOS". Só a área da moldura (com uma pequena folga) é lida e guardada. Se o produto veio do scanner e não tem ingredientes em lugar nenhum, a câmera abre sozinha logo depois do resultado, com "Agora não" para voltar. Sem câmera ao vivo, volta para os botões de foto e galeria.
**RN17b.** Se o texto lido não tiver "ALÉRGICOS", o app avisa e sugere fotografar de novo incluindo o aviso, que é onde aparece "contém leite" ou "pode conter leite".
**RN17c.** Envio ao Open Food Facts: só aparece com conta, para produtos sem ingredientes no OFF, e quando a função tem a conta do app configurada. Vem desmarcado da primeira vez (o app lembra a escolha) e só fica ativo se o compartilhamento no APLsafe estiver marcado. O texto enviado é o que a pessoa revisou. Foto e texto ficam públicos no OFF com licença livre, sem o nome da pessoa. Falha no envio ao OFF não impede guardar no APLsafe.
**RN17d.** A foto vai em JPEG de até 1.600 px no lado maior e fica guardada junto com o texto (`label_texts.photo`), com o resultado do envio (`off_status`: sent, error; `off_at`).
**RN17.** O OCR descarta o que vem antes de "Ingredientes:" quando encontra essa palavra, junta linhas quebradas e reduz a imagem a no máximo 2.400 px antes de ler. Menos de 10 caracteres lidos = pede outra foto.

## 5. Salvos

**RN18.** Listas de compras e "Já compramos" são separados. Pôr um produto numa lista também o põe em "Já compramos" (que é de cada pessoa e serve para o alerta de mudança). Tirar da lista não mexe em "Já compramos".
**RN18a. Lista compartilhada.** Compartilha-se uma lista de cada vez, nunca o perfil. O convite (6 letras) vale 7 dias e leva o prazo de acesso escolhido pelo dono (1 dia, 1 semana, 1 mês ou sem prazo), contado a partir da entrada. Quando o prazo vence, a lista some para a pessoa. O dono pode tirar alguém a qualquer hora (isso também cancela o convite aberto). Só o dono renomeia, apaga e convida. Os vereditos da lista seguem o rigor de quem a criou. Cada item guarda o primeiro nome de quem pôs (`added_by`). Sem login, as listas ficam só no aparelho e sobem para a conta no primeiro login.
**RN19.** "Comprado" só existe para item na lista. Tirar da lista desmarca o comprado.
**RN20.** "Tirar os comprados" tira da lista os itens marcados; eles continuam em "Já compramos".
**RN21.** Sincronização: ao entrar ou voltar a ficar online, o app envia as remoções pendentes, baixa os salvos da conta e, para cada produto, fica com a versão de data de atualização mais recente (a do aparelho ou a do servidor).
**RN22.** Limite de 1.000 produtos salvos por conta. A imagem só é aceita se vier de um endereço `https://...openfoodfacts.org/`.

## 6. Receitas

**RN23.** Receita pública: sem dono (`owner_id` vazio). Receita privada: tem dono e só ele vê, edita ou apaga.
**RN24.** Receita privada nunca é marcada como revisada (regra no banco). Receita pública sem revisão aparece com "Em revisão".
**RN24a. Sair de "Em revisão".** Uma receita pública fica conferida (`reviewed = true`) quando foi revisada pela equipe (`curated = true`) ou quando 2 pessoas marcam "Fiz e deu certo". Em qualquer caso, basta um "Não deu certo" para a receita voltar à revisão. A API recalcula isso a cada voto. Na tela, a receita mostra também se algum ingrediente tem leite pelo verificador e marca os industrializados com "Conferir marca".
**RN25.** Nome obrigatório (até 160 caracteres) e pelo menos um ingrediente. Tipo é `doce`, `salgado` ou `cafe` (padrão `salgado`). Até 60 ingredientes de 300 caracteres e 60 passos de 1.000.
**RN26.** Limite de 500 receitas privadas por conta.
**RN27.** Guardar receita com leite é permitido, mas só depois de um aviso e da confirmação "Guardar assim mesmo".
**RN28.** Sem internet ou sem resposta da API, o app usa a última lista de receitas guardada no aparelho e, na falta dela, as 9 receitas embutidas no próprio `index.html`.

## 7. Conta e segurança

**RN29.** Login por e-mail e senha (mínimo de 8 caracteres). Não há confirmação de e-mail.
**RN30.** A API identifica a pessoa pelo token JWT do Neon Auth, verificado com as chaves públicas (JWKS) do próprio Neon Auth: assinatura, validade (`exp`/`nbf`, com 30 s de tolerância) e emissor.
**RN31.** A API só aceita chamadas de navegador vindas das origens permitidas (padrão `https://aplsafe.netlify.app`).
**RN32.** Mensagens de erro são em português e não expõem detalhes do servidor.

## 8. Open Food Facts

**RN33.** No máximo 9 chamadas ao Open Food Facts por minuto por aparelho. Passou disso, o app pede uma pausa e diz quantos segundos esperar (ou usa o produto em cache, se houver).
**RN34.** A busca por nome ignora palavras como "de", "com", "sem", "tipo" e procura qualquer uma das palavras restantes.
**RN35.** Um produto em cache é reutilizado sem nova chamada quando está sem internet ou quando já foi baixado completo nesta sessão.

## 9. Avisos obrigatórios

**RN36.** Todo resultado de produto mostra a origem dos dados, a idade deles, a versão das regras e o lembrete de conferir a embalagem. O verificador de texto colado avisa que a lista de termos não é completa e sugere o SAC do fabricante.
