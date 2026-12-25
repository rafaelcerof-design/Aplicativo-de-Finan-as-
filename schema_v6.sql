-- Atualizacao v6: cole no Supabase (SQL Editor) e clique em Run (precisa do schema_v5.sql)
-- Familias novas tambem nascem com convite valido por 7 dias
alter table households alter column invite_expires_at set default (now() + interval '7 days');
update households set invite_expires_at = now() + interval '7 days' where invite_expires_at is null;
