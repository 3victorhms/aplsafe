-- Melhorias de dezembro/2026: regras do verificador no banco, lista compartilhada, relatos com data.
-- Rode uma vez, na ordem. Tudo é aditivo (não apaga dados).

create table if not exists admins (user_id text primary key, created_at timestamptz not null default now());

create table if not exists rule_versions (
  version serial primary key,
  rules jsonb not null,
  note text,
  published_by text,
  published_at timestamptz not null default now()
);

create table if not exists rule_tests (
  id serial primary key,
  name text not null,
  text text not null,
  expected text not null check (expected in ('ok','wa','no','nd')),
  created_at timestamptz not null default now()
);

create table if not exists shares (
  member_id text primary key,
  owner_id text not null,
  created_at timestamptz not null default now(),
  check (member_id <> owner_id)
);
create index if not exists shares_owner on shares (owner_id);

create table if not exists share_invites (
  code text primary key,
  owner_id text not null,
  expires_at timestamptz not null
);

alter table saved_products add column if not exists added_by text;

-- A versão 1 das regras e os rótulos de referência vêm de api/seed.json: a função grava os dois
-- na primeira chamada a /rules, se as tabelas estiverem vazias.

-- quem pode editar as regras (id do usuário no Neon Auth)
-- insert into admins (user_id) values ('<id do usuário>');
