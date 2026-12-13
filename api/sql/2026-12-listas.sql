-- Várias listas de compras com nome, cada uma compartilhável com convite e prazo (dez/2026).
-- As tabelas shares e share_invites deixam de ser usadas (o perfil não é mais compartilhado).
create table if not exists shopping_lists (
  id bigserial primary key,
  owner_id text not null,
  name text not null check (length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shopping_lists_owner on shopping_lists (owner_id);
create table if not exists list_items (
  list_id bigint not null references shopping_lists (id) on delete cascade,
  code text not null,
  name text not null,
  brand text,
  image text,
  verdict text not null default 'nd',
  checked boolean not null default false,
  added_by text,
  updated_at timestamptz not null default now(),
  primary key (list_id, code)
);
create table if not exists list_members (
  list_id bigint not null references shopping_lists (id) on delete cascade,
  user_id text not null,
  expires_at timestamptz,            -- null = sem prazo
  added_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index if not exists list_members_user on list_members (user_id);
create table if not exists list_invites (
  code text primary key,
  list_id bigint not null references shopping_lists (id) on delete cascade,
  access_days int check (access_days in (1, 7, 30)),   -- null = acesso sem prazo
  expires_at timestamptz not null,                     -- o convite em si vale 7 dias
  created_at timestamptz not null default now()
);
create index if not exists list_invites_list on list_invites (list_id);
