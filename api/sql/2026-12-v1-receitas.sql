-- v1: receitas públicas conferidas pela equipe (sem leite e derivados).
-- curated = conferida à mão; reviewed continua sendo o que o app mostra.
alter table recipes add column if not exists curated boolean not null default false;
update recipes set curated = true, reviewed = true, updated_at = now() where owner_id is null and id between 1 and 9;
update recipes set tip = 'Já é sem leite. Confira o rótulo de embutidos como paio e linguiça, que às vezes levam caseinato, e faça a farofa com azeite em vez de manteiga.', updated_at = now() where slug = 'feijoada' and owner_id is null;
