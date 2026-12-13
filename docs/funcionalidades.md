# Funcionalidades

Lista do que existe na `main`. O app tem quatro páginas: **Início**, **Produtos**, **Receitas** e **Perfil** (endereços `#inicio`, `#produtos`, `#receitas`, `#perfil`), mais `#regras` para quem cuida das regras do verificador.

Legenda da coluna **Conta**: "não" funciona sem login; "opcional" funciona sem login e sincroniza com login; "sim" exige login.

## Conferir produtos

| # | Funcionalidade | Onde | Conta | Detalhes |
| --- | --- | --- | --- | --- |
| F01 | Busca por nome | Início, Produtos › Nome | não | Busca no Open Food Facts, até 24 resultados, cada um já com o veredito. Exemplos prontos: "Danix morango", "Salsicha", "Bebida de aveia", "Requeijão". |
| F02 | Leitura do código de barras pela câmera | Botão Escanear | não | EAN-13, EAN-8, UPC-A e UPC-E. Usa o `BarcodeDetector` do navegador e, se não houver, o leitor zxing-wasm servido pelo próprio site. Vibra ao ler. |
| F03 | Código digitado | Produtos › Código, janela do scanner | não | Aceita de 8 a 14 dígitos; o resto é ignorado. |
| F04 | Código por foto | Produtos › Código | não | Lê o código de barras de uma imagem da galeria. |
| F05 | Conferir rótulo (colar ou foto) | Início › No mercado, Produtos › Rótulo | não | Uma entrada só para o rótulo na mão: "Ler foto do rótulo" ou colar o texto. No PC e tablet o resultado se atualiza enquanto digita. |
| F06 | Resultado do produto | Painel de detalhe (folha no celular) | não | Veredito com palavra, ícone e cor ("Sem leite no rótulo", "Confira o rótulo", "Tem leite", "Sem rótulo na base"); logo abaixo, a origem do dado, a idade dele e a versão das regras. Depois, a lista de ingredientes com os termos destacados, o próximo passo (opções parecidas) e a explicação de cada termo. |
| F06a | Origem e idade do dado | Resultado do produto e do rótulo colado | não | Fonte (base aberta, foto sua, foto de outra pessoa, rótulo colado) e há quanto tempo. Dado velho demais para a fonte nunca dá "Sem leite no rótulo": cai para "Confira o rótulo" (RN02a). |
| F06b | Pode comer? | Resultado do produto e do rótulo colado | não | Monta uma mensagem com o veredito, o motivo, os ingredientes e a fonte, para mandar a quem tem APLV pelo compartilhar do celular (ou copiar). |
| F07 | Ler o rótulo pela foto (OCR) | Produtos sem ingredientes, ou "Ler pela foto" | não | Câmera ou galeria. A leitura é feita no aparelho (tesseract.js, português). A pessoa revisa e corrige o texto antes de verificar. |
| F08 | Compartilhar o texto lido | Janela do OCR | sim | Com conta, o texto (e a foto) ficam guardados para o mesmo código de barras e aparecem para qualquer pessoa que buscar o produto depois. Nome e e-mail não aparecem. |
| F08a | Câmera guiada para o rótulo | "Fotografar o rótulo"; abre sozinha quando o código escaneado está sem dados | não | Vídeo ao vivo com moldura para ingredientes e "ALÉRGICOS", botão de disparo, lanterna (se o aparelho tiver) e galeria. Avisa quando a frase ALÉRGICOS não foi lida. |
| F08b | Enviar ao Open Food Facts | Janela do OCR | sim | Opcional, com consentimento: manda a foto e o texto revisado à base aberta, para o produto deixar de ficar sem dados para todo mundo. |
| F09 | Produto fora da base | Resultado "Produto não encontrado" | não | Oferece fotografar, colar o rótulo ou cadastrar no Open Food Facts. Se alguém já enviou o texto, o produto aparece com esse texto. |
| F10 | Termos que indicam leite | Produtos | não | Tabela de consulta: caseína, soro, lactoalbumina, lactoglobulina, lactoferrina, manteiga/ghee, nata, composto lácteo, sólidos lácteos, lactose, "zero lactose", "pode conter". |
| F11 | Últimas consultas | Perfil | não | As 8 últimas consultas com o veredito. Sem conta ficam no aparelho; com conta, as 20 últimas são sincronizadas (`/history`). Pode ser apagado no Perfil. |
| F11a | Opções parecidas | Resultado "Tem leite" ou "Confira o rótulo", logo abaixo dos ingredientes | não | Busca produtos do Brasil na mesma categoria do Open Food Facts cujo rótulo não lista leite. Cada um mostra o próprio veredito, já com a idade do dado. |
| F11b | Relatos sobre o produto | Resultado do produto | sim | "Consumimos sem reação" / "Tivemos reação", um voto por pessoa, com os totais. |
| F11d | Relato de reação em destaque | Topo do resultado, lista de compras | não | Se alguém relatou reação nos últimos 2 anos, um aviso "Houve reação" aparece acima do veredito, mesmo com o rótulo limpo, com o número de famílias e a data do último relato. |
| F11c | Aviso de outras alergias | Guardado | não | Desligado em dez/2026 para manter o foco em APLV (`OA_READY=false`). O código continua no app. |

## Lista de compras

Favoritos e lista viraram uma coisa só em dez/2026: a aba **Lista** tem "Lista de compras" e "Já compramos".

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F12 | Já compramos | opcional | O que já passou pela lista fica aqui, com "Pôr na lista" para comprar de novo. O app continua acompanhando esses produtos (F16a). |
| F13 | Pôr na lista de compras | opcional | Botão no resultado do produto. Também passa a acompanhar o produto. A aba Lista e o Início mostram quantos itens faltam comprar. |
| F14 | Marcar como comprado e "Tirar os comprados" | opcional | Itens marcados vão para o fim da lista. |
| F15 | Sincronizar entre aparelhos | sim | Sem conta, tudo fica no aparelho. Ao entrar, o que estava no aparelho é enviado e mesclado com a conta. |
| F16 | Veredito salvo atualizado | opcional | Ao reabrir um produto salvo, o veredito e o nome guardados são atualizados se mudaram. |
| F16b | Várias listas, cada uma compartilhável | compartilhar: sim | Na aba Lista dá para criar, renomear e apagar listas e escolher qual usar. "Pôr na lista" usa a última lista escolhida, com um seletor ao lado para trocar. Cada lista tem o próprio convite (código de 6 letras, vale 7 dias) com prazo de acesso: 1 dia, 1 semana, 1 mês ou sem prazo. O dono vê quem entrou e pode tirar a pessoa; quem entrou pode sair. Cada item mostra quem pôs. |
| F16a | Alerta de mudança nos produtos da lista | opcional | Guarda uma impressão digital dos ingredientes e alérgenos de cada favorito e reconfere até 4 por dia. Se a receita do produto piorou, mostra um alerta no item. |

## Receitas

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F17 | Coletânea de receitas sem leite | não | Filtros Todas, Doces, Salgados, Café da manhã e Minhas receitas; busca por nome ou ingrediente. As conferidas vêm primeiro; as outras têm a etiqueta "Em revisão". |
| F17a | Receitas conferidas pelo verificador | não | Cada ingrediente passa pelo verificador. Ingrediente com leite ganha "Tem leite"; industrializado (chocolate, fermento, margarina, embutidos…) ganha "Conferir marca", que busca o produto. A receita mostra o que falta para sair de "Em revisão" (RN24a). |
| F18 | Receita do dia | não | No Início, uma receita pública diferente a cada dia do ano. |
| F19 | Receitas privadas | sim | Criar, editar e apagar (apagar pede um segundo toque). Campos: nome, tipo, tempo, rendimento, ingredientes, modo de preparo, observações. Etiqueta "Privada". |
| F20a | Relatos das receitas | sim | "Fiz e deu certo" / "Não deu certo", um voto por pessoa, com os totais no cartão. Filtro por outras alergias do Perfil. |
| F20 | Aviso de leite na receita | sim | Ao guardar, o verificador lê os ingredientes. Se achar leite ou ponto de atenção, avisa e pede confirmação ("Guardar assim mesmo"). A receita privada mostra o veredito no cartão. |

## Perfil e conta

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F21 | Nome de quem tem APLV | não | Guardado no aparelho e, com conta, no perfil (`/profile`). |
| F22 | Nível de rigor | não | "Tratar 'pode conter leite' como 'Tem leite'" (desligado por padrão) e "Tratar lactose como 'Tem leite'" (ligado por padrão). Mudar reavalia na hora os resultados na tela. |
| F22c | Abrir o leitor ao abrir o app | não | Modo mercado, ligado por padrão: no celular, abrir o app no Início já liga o leitor de código, se a câmera já foi liberada antes. |
| F22e | Aparência (tema) | não | Automático (segue o claro/escuro do aparelho, padrão), Claro ou Escuro. Fica só no aparelho (`aplsafe-theme` no localStorage) e é aplicado antes de a página aparecer, sem piscar. A cor da barra do navegador acompanha o tema. |
| F22d | Regras do verificador | sim (só quem cuida das regras) | Página `#regras`: termos de leite com o resultado de cada um, novo termo, rótulos de teste, publicação de nova versão e volta para uma versão antiga. Veja RN04a a RN04d. |
| F22a | Outras alergias | — | Guardado em dez/2026 (fora da tela). |
| F22b | Cartão de alergia | não | Em português, inglês e espanhol, com recado opcional para caso de reação. Imprimir, compartilhar texto ou mostrar em tela cheia. |
| F23 | Criar conta e entrar | — | Página própria (`#entrar`). E-mail e senha (mínimo 8 caracteres) ou Google, pelo Neon Auth. O botão da Apple fica escondido até haver conta Apple Developer. Sem confirmação de e-mail. |
| F24 | Sair da conta | — | Limpa a sessão e o cache de receitas privadas do aparelho. |

## App instalável e sem internet

| # | Funcionalidade | Detalhes |
| --- | --- | --- |
| F25 | Instalar na tela inicial | Botão "Instalar app" no Chrome/Android; instruções de "Adicionar à Tela de Início" no Safari/iPhone. Ícone de vaca com X. Atalhos para Produtos e Receitas. |
| F26 | Uso sem internet | A página, ícones e bibliotecas ficam em cache. Receitas, a lista, os últimos 300 produtos abertos, os últimos 40 rótulos enviados e as regras do verificador ficam no aparelho. Uma faixa avisa quantos produtos estão salvos, e o resultado diz "Salvo no aparelho". |
| F27 | Layouts por tamanho de tela | Celular (até 699 px): barra inferior com Escanear no centro, Início com o botão grande de escanear e quatro botões grandes (modo mercado), e resultado em folha. Tablet (700 a 1179 px): trilho lateral e duas colunas. Computador (1180 px ou mais): menu no topo e três colunas. |
| F28 | Movimento reduzido | Animações respeitam a preferência "reduzir movimento" do sistema. |
