-- Atualizacao v4 (viagens): cole no Supabase (SQL Editor) e clique em Run
create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  notes text,
  start_date date,
  end_date date,
  budget numeric(12,2) not null default 0,
  created_at timestamptz default now()
);
create table if not exists trip_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  household_id uuid not null references households on delete cascade,
  date date,
  description text not null,
  amount numeric(12,2) not null,
  category text default 'Sem categoria',
  created_at timestamptz default now()
);
alter table trips enable row level security;
alter table trip_expenses enable row level security;
drop policy if exists tr_all on trips;
create policy tr_all on trips for all using (is_member(household_id)) with check (is_member(household_id));
drop policy if exists te_all on trip_expenses;
create policy te_all on trip_expenses for all using (is_member(household_id)) with check (is_member(household_id));
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
