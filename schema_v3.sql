alter table transactions add column if not exists ref_month text;
update transactions set ref_month = to_char(date, 'YYYY-MM') where ref_month is null;
