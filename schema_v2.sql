-- Atualizacao v2: cole no Supabase (SQL Editor) e clique em Run
alter table goals add column if not exists kind text default 'anual';

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  name text not null,
  category text default 'Outros',
  cost numeric(12,2) not null default 0,
  done boolean not null default false
);
alter table projects enable row level security;
drop policy if exists pj_all on projects;
create policy pj_all on projects for all using (is_member(household_id)) with check (is_member(household_id));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
