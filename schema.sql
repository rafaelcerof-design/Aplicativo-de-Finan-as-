-- Cole tudo isto no Supabase: menu SQL Editor > New query > Run

create extension if not exists pgcrypto;

create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null default substr(md5(random()::text), 1, 8),
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);

create table if not exists members (
  household_id uuid references households on delete cascade,
  user_id uuid references auth.users on delete cascade,
  primary key (household_id, user_id)
);

create table if not exists recurring (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  amount numeric(12,2) not null,
  due_day int not null default 10,
  category text default 'Contas',
  active boolean default true
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  date date not null,
  description text not null,
  amount numeric(12,2) not null,
  type text not null check (type in ('entrada','saida')),
  category text default 'Outros',
  method text default 'Pix',
  installment_no int,
  installment_total int,
  group_id uuid,
  recurring_id uuid references recurring on delete set null,
  paid boolean default false,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
create index if not exists tx_house_date on transactions (household_id, date);

create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  target numeric(12,2) not null,
  saved numeric(12,2) not null default 0
);

-- Funcao auxiliar: o usuario logado pertence a esta familia?
create or replace function is_member(hid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from members where household_id = hid and user_id = auth.uid())
$$;

alter table households enable row level security;
alter table members enable row level security;
alter table recurring enable row level security;
alter table transactions enable row level security;
alter table goals enable row level security;

drop policy if exists h_sel on households;
create policy h_sel on households for select using (is_member(id));
drop policy if exists m_sel on members;
create policy m_sel on members for select using (user_id = auth.uid() or is_member(household_id));
drop policy if exists r_all on recurring;
create policy r_all on recurring for all using (is_member(household_id)) with check (is_member(household_id));
drop policy if exists t_all on transactions;
create policy t_all on transactions for all using (is_member(household_id)) with check (is_member(household_id));
drop policy if exists g_all on goals;
create policy g_all on goals for all using (is_member(household_id)) with check (is_member(household_id));

-- Criar familia (quem cria entra automaticamente)
create or replace function create_household(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'nao autenticado'; end if;
  insert into households (name) values (p_name) returning id into hid;
  insert into members (household_id, user_id) values (hid, auth.uid());
  return hid;
end $$;

-- Entrar em uma familia com o codigo de convite
create or replace function join_household(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'nao autenticado'; end if;
  select id into hid from households where invite_code = lower(trim(p_code));
  if hid is null then raise exception 'codigo invalido'; end if;
  insert into members (household_id, user_id) values (hid, auth.uid()) on conflict do nothing;
  return hid;
end $$;

revoke all on function create_household(text) from public;
revoke all on function join_household(text) from public;
grant execute on function create_household(text) to authenticated;
grant execute on function join_household(text) to authenticated;
