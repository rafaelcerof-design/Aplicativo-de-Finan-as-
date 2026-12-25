-- Atualizacao v5: cole no Supabase (SQL Editor) e clique em Run
-- (precisa do schema_v3.sql ja rodado: coluna ref_month)

-- 1) Convite com validade (7 dias) e que pode ser trocado
alter table households add column if not exists invite_expires_at timestamptz;
update households set invite_expires_at = now() + interval '7 days' where invite_expires_at is null;

create or replace function join_household(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'nao autenticado'; end if;
  select id into hid from households
   where invite_code = lower(trim(p_code)) and (invite_expires_at is null or invite_expires_at > now());
  if hid is null then raise exception 'codigo invalido ou expirado'; end if;
  insert into members (household_id, user_id) values (hid, auth.uid()) on conflict do nothing;
  return hid;
end $$;

create or replace function regenerate_invite(p_hid uuid) returns json
language plpgsql security definer set search_path = public as $$
declare c text; e timestamptz;
begin
  if auth.uid() is null or not is_member(p_hid) then raise exception 'sem permissao'; end if;
  c := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  e := now() + interval '7 days';
  update households set invite_code = c, invite_expires_at = e where id = p_hid;
  return json_build_object('code', c, 'expires', e);
end $$;
revoke all on function regenerate_invite(uuid) from public;
grant execute on function regenerate_invite(uuid) to authenticated;

-- 2) Contas fixas nao duplicam no mesmo mes
-- So cria a trava se nao houver duplicadas hoje (nada e apagado por este script).
do $$
begin
  if exists (select 1 from transactions where recurring_id is not null group by recurring_id, ref_month having count(*) > 1) then
    raise notice 'Existem contas fixas duplicadas no mesmo mes. Apague as repetidas no app (Extrato) e rode este arquivo de novo.';
  else
    create unique index if not exists tx_recurring_month_uniq on transactions (recurring_id, ref_month);
  end if;
end $$;
