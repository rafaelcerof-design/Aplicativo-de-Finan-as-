-- Atualizacao v6 (seguranca): cole no Supabase (SQL Editor) e clique em Run
-- Precisa dos v3, v4 e v5 ja rodados.

-- 1) Convite mais forte (12 caracteres) e sempre com validade de 7 dias
alter table households alter column invite_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
alter table households alter column invite_expires_at set default now() + interval '7 days';
-- familias que ficaram sem validade passam a ter 7 dias
update households set invite_expires_at = now() + interval '7 days' where invite_expires_at is null;

-- 2) Limite de tentativas de codigo (5 erros em 15 minutos bloqueiam)
create table if not exists join_attempts (user_id uuid not null, at timestamptz not null default now());
alter table join_attempts enable row level security;   -- sem politicas: so as funcoes acessam
create index if not exists join_attempts_user_at on join_attempts (user_id, at);

create or replace function join_household(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'nao autenticado'; end if;
  if (select count(*) from join_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 5 then
    raise exception 'muitas tentativas';
  end if;
  select id into hid from households
   where invite_code = lower(trim(p_code)) and (invite_expires_at is null or invite_expires_at > now());
  if hid is null then
    insert into join_attempts (user_id) values (auth.uid());
    return null;                       -- o app mostra "codigo invalido ou vencido"
  end if;
  insert into members (household_id, user_id) values (hid, auth.uid()) on conflict do nothing;
  return hid;
end $$;
revoke all on function join_household(text) from public;
grant execute on function join_household(text) to authenticated;

create or replace function regenerate_invite(p_hid uuid) returns json
language plpgsql security definer set search_path = public as $$
declare c text; e timestamptz;
begin
  if auth.uid() is null or not is_member(p_hid) then raise exception 'sem permissao'; end if;
  c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  e := now() + interval '7 days';
  update households set invite_code = c, invite_expires_at = e where id = p_hid;
  return json_build_object('code', c, 'expires', e);
end $$;
revoke all on function regenerate_invite(uuid) from public;
grant execute on function regenerate_invite(uuid) to authenticated;

-- 3) Limites de tamanho e formato (NOT VALID: nao mexe nos dados que ja existem)
alter table transactions drop constraint if exists tx_limits;
alter table transactions add constraint tx_limits check (char_length(description) <= 200 and amount between -9999999999 and 9999999999 and (ref_month is null or ref_month ~ '^\d{4}-(0[1-9]|1[0-2])$')) not valid;
alter table recurring drop constraint if exists rec_limits;
alter table recurring add constraint rec_limits check (char_length(name) <= 200) not valid;
alter table goals drop constraint if exists goals_limits;
alter table goals add constraint goals_limits check (char_length(name) <= 200) not valid;
alter table projects drop constraint if exists proj_limits;
alter table projects add constraint proj_limits check (char_length(name) <= 200) not valid;
alter table trips drop constraint if exists trips_limits;
alter table trips add constraint trips_limits check (char_length(name) <= 200 and char_length(coalesce(notes, '')) <= 500) not valid;
alter table trip_expenses drop constraint if exists texp_limits;
alter table trip_expenses add constraint texp_limits check (char_length(description) <= 200) not valid;
alter table households drop constraint if exists hh_limits;
alter table households add constraint hh_limits check (char_length(name) <= 100) not valid;

-- 4) Visitante sem login nao tem acesso direto as tabelas
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
