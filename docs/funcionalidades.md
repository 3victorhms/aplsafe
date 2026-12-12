# Funcionalidades

Lista do que existe na `main`. O app tem quatro páginas: **Início**, **Produtos**, **Receitas** e **Perfil** (endereços `#inicio`, `#produtos`, `#receitas`, `#perfil`).

Legenda da coluna **Conta**: "não" funciona sem login; "opcional" funciona sem login e sincroniza com login; "sim" exige login.

## Conferir produtos

| # | Funcionalidade | Onde | Conta | Detalhes |
| --- | --- | --- | --- | --- |
| F01 | Busca por nome | Início, Produtos › Nome | não | Busca no Open Food Facts, até 24 resultados, cada um já com o veredito. Exemplos prontos: "Danix morango", "Salsicha", "Bebida de aveia", "Requeijão". |
| F02 | Leitura do código de barras pela câmera | Botão Escanear | não | EAN-13, EAN-8, UPC-A e UPC-E. Usa o `BarcodeDetector` do navegador e, se não houver, o leitor zxing-wasm servido pelo próprio site. Vibra ao ler. |
| F03 | Código digitado | Produtos › Código, janela do scanner | não | Aceita de 8 a 14 dígitos; o resto é ignorado. |
| F04 | Código por foto | Produtos › Código | não | Lê o código de barras de uma imagem da galeria. |
| F05 | Colar rótulo | Início ("Tem o rótulo na mão?"), Produtos › Rótulo | não | Verifica qualquer texto de ingredientes. No PC e tablet o resultado se atualiza enquanto digita. |
| F06 | Resultado do produto | Painel de detalhe (folha no celular) | não | Veredito, lista de ingredientes com os termos destacados por cor, explicação de cada termo encontrado, origem e data dos dados, link para a ficha no Open Food Facts. |
| F07 | Ler o rótulo pela foto (OCR) | Produtos sem ingredientes, ou "Ler pela foto" | não | Câmera ou galeria. A leitura é feita no aparelho (tesseract.js, português). A pessoa revisa e corrige o texto antes de verificar. |
| F08 | Compartilhar o texto lido | Janela do OCR | sim | Com conta, o texto (e a foto) ficam guardados para o mesmo código de barras e aparecem para qualquer pessoa que buscar o produto depois. Nome e e-mail não aparecem. |
| F08a | Câmera guiada para o rótulo | "Fotografar o rótulo"; abre sozinha quando o código escaneado está sem dados | não | Vídeo ao vivo com moldura para ingredientes e "ALÉRGICOS", botão de disparo, lanterna (se o aparelho tiver) e galeria. Avisa quando a frase ALÉRGICOS não foi lida. |
| F08b | Enviar ao Open Food Facts | Janela do OCR | sim | Opcional, com consentimento: manda a foto e o texto revisado à base aberta, para o produto deixar de ficar sem dados para todo mundo. |
| F09 | Produto fora da base | Resultado "Produto não encontrado" | não | Oferece fotografar, colar o rótulo ou cadastrar no Open Food Facts. Se alguém já enviou o texto, o produto aparece com esse texto. |
| F10 | Termos que indicam leite | Produtos | não | Tabela de consulta: caseína, soro, lactoalbumina, lactoglobulina, lactoferrina, manteiga/ghee, nata, composto lácteo, sólidos lácteos, lactose, "zero lactose", "pode conter". |
| F11 | Últimas consultas | Início, Produtos, Perfil | não | As 8 últimas consultas com o veredito. Sem conta ficam no aparelho; com conta, as 20 últimas são sincronizadas (`/history`). Pode ser apagado no Perfil. |
| F11a | Opções seguras parecidas | Resultado Não seguro ou Atenção | não | Busca produtos do Brasil na mesma categoria do Open Food Facts que o verificador considera seguros. |
| F11b | Relatos sobre o produto | Resultado do produto | sim | "Consumimos sem reação" / "Tivemos reação", um voto por pessoa, com os totais. |
| F11c | Aviso de outras alergias | Resultado do produto | não | Se o Perfil tiver outras alergias marcadas, uma faixa abaixo do veredito avisa quando o produto as contém. Nunca muda o veredito do leite. |

## Salvos: favoritos e lista de compras

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F12 | Favoritar produto | opcional | Botão no resultado do produto. |
| F13 | Pôr na lista de compras | opcional | Botão no resultado do produto. A aba Salvos mostra quantos itens faltam comprar. |
| F14 | Marcar como comprado e "Tirar os comprados" | opcional | Itens marcados vão para o fim da lista. |
| F15 | Sincronizar entre aparelhos | sim | Sem conta, tudo fica no aparelho. Ao entrar, o que estava no aparelho é enviado e mesclado com a conta. |
| F16 | Veredito salvo atualizado | opcional | Ao reabrir um produto salvo, o veredito e o nome guardados são atualizados se mudaram. |
| F16a | Alerta de mudança nos favoritos | opcional | Guarda uma impressão digital dos ingredientes e alérgenos de cada favorito e reconfere até 4 por dia. Se a receita do produto piorou, mostra um alerta no item. |

## Receitas

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F17 | Coletânea de receitas sem leite | não | Filtros Todas, Doces, Salgados, Café da manhã e Minhas receitas; busca por nome ou ingrediente. Receitas ainda não revisadas têm a etiqueta "Em revisão". |
| F18 | Receita do dia | não | No Início, uma receita pública diferente a cada dia do ano. |
| F19 | Receitas privadas | sim | Criar, editar e apagar (apagar pede um segundo toque). Campos: nome, tipo, tempo, rendimento, ingredientes, modo de preparo, observações. Etiqueta "Privada". |
| F20a | Relatos das receitas | sim | "Fiz e deu certo" / "Não deu certo", um voto por pessoa, com os totais no cartão. Filtro por outras alergias do Perfil. |
| F20 | Aviso de leite na receita | sim | Ao guardar, o verificador lê os ingredientes. Se achar leite ou ponto de atenção, avisa e pede confirmação ("Guardar assim mesmo"). A receita privada mostra o veredito no cartão. |

## Perfil e conta

| # | Funcionalidade | Conta | Detalhes |
| --- | --- | --- | --- |
| F21 | Nome de quem tem APLV | não | Guardado no aparelho e, com conta, no perfil (`/profile`). |
| F22 | Nível de rigor | não | "Tratar 'pode conter leite' como não seguro" (desligado por padrão) e "Tratar lactose como não seguro" (ligado por padrão). Mudar reavalia na hora os resultados na tela. |
| F22a | Outras alergias | não | Trigo, ovo, soja, amendoim, castanhas, peixe, crustáceos e látex. Só geram avisos secundários; o app continua focado no leite. |
| F22b | Cartão de alergia | não | Em português, inglês e espanhol, com recado opcional para caso de reação. Imprimir, compartilhar texto ou mostrar em tela cheia. |
| F23 | Criar conta e entrar | — | Página própria (`#entrar`). E-mail e senha (mínimo 8 caracteres) ou Google, pelo Neon Auth. Apple está pronto no código, mas desligado. Sem confirmação de e-mail. |
| F24 | Sair da conta | — | Limpa a sessão e o cache de receitas privadas do aparelho. |

## App instalável e sem internet

| # | Funcionalidade | Detalhes |
| --- | --- | --- |
| F25 | Instalar na tela inicial | Botão "Instalar app" no Chrome/Android; instruções de "Adicionar à Tela de Início" no Safari/iPhone. Ícone de vaca com X. Atalhos para Produtos e Receitas. |
| F26 | Uso sem internet | A página, ícones e bibliotecas ficam em cache. Receitas, salvos, os últimos 40 produtos abertos e os últimos 40 rótulos enviados ficam no aparelho. Uma faixa avisa quando está sem internet. |
| F27 | Layouts por tamanho de tela | Celular (até 699 px): barra inferior com Escanear no centro e resultado em folha. Tablet (700 a 1179 px): trilho lateral e duas colunas. Computador (1180 px ou mais): menu no topo e três colunas. |
| F28 | Movimento reduzido | Animações respeitam a preferência "reduzir movimento" do sistema. |
