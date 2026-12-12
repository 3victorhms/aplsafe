# Visão geral

## O que é

O **APLsafe** é um app web instalável (PWA) que ajuda famílias de pessoas com **APLV**, a alergia à proteína do leite de vaca, a:

1. **Conferir produtos**: dizer se o rótulo de um produto industrializado lista leite, pede conferência ou não lista, lendo a lista de ingredientes.
2. **Achar receitas sem leite**: uma coletânea pública e um caderno de receitas privado de cada pessoa.

Site: https://aplsafe.netlify.app

## Para quem

- Pais e cuidadores de crianças com APLV, que conferem rótulos no mercado, muitas vezes pelo celular e com pressa.
- Pessoas adultas com APLV.

O app é focado só em APLV. Expandir para outras alergias foi discutido e está fora do escopo da `main` (veja [Pendências](pendencias.md)).

## Princípios

- **Proteína, não lactose.** APLV é reação à proteína do leite. "Zero lactose" não é "sem leite", e o app trata isso como Atenção.
- **Na dúvida, avisar.** O verificador prefere um falso alarme a deixar passar leite. Termos ambíguos (margarina, chocolate, aroma de manteiga) viram Atenção.
- **O rótulo na mão manda.** Todo resultado lembra que a base pode estar incompleta e que a embalagem e a orientação médica valem mais.
- **Funciona sem conta.** Verificar, buscar, ver receitas, favoritar e montar a lista de compras funcionam sem login. A conta serve para sincronizar e para contribuir.
- **Funciona sem internet** para o que já foi aberto: receitas, salvos e produtos consultados.
- **Nenhum segredo no repositório.** O repositório é público; credenciais ficam no Neon.

## Limites conhecidos

- A qualidade depende do Open Food Facts, preenchido por voluntários. Muitos produtos brasileiros não têm lista de ingredientes ("Sem dados").
- O verificador é uma lista de termos e expressões regulares em português (com alguns termos em inglês e espanhol). Texto em outro idioma ou com erro de digitação pode escapar.
- O OCR (leitura da foto) roda no aparelho e pode errar letras; por isso a pessoa revisa o texto antes de verificar.

## Glossário

| Termo | Significado |
| --- | --- |
| APLV | Alergia à proteína do leite de vaca |
| Veredito | Resultado do verificador: Sem leite no rótulo, Confira o rótulo, Tem leite ou Sem rótulo na base (`ok`, `wa`, `no`, `nd` no código) |
| Rigor | Duas opções do Perfil que endurecem ou afrouxam o veredito ("pode conter" e lactose) |
| OFF | Open Food Facts, base aberta de produtos alimentícios |
| Rótulo enviado | Texto de ingredientes lido de uma foto por um usuário e compartilhado para o mesmo código de barras |
| Salvos | Favoritos e lista de compras |
| Receita pública | Receita da coletânea do app (`owner_id` vazio) |
| Receita privada | Receita criada por um usuário, só ele vê |
| PWA | Progressive Web App: site que instala na tela inicial e abre sem internet |
