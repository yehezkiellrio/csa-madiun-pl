begin;

create table if not exists public.stock_onhand (
  stock_code text primary key,
  stock_name text not null,
  brand_name text not null,
  pack_name text not null,
  onhand numeric(14,2) not null check (onhand >= 0),
  updated_at timestamptz not null default now()
);
create index if not exists stock_onhand_brand_idx on public.stock_onhand (brand_name);

create table if not exists public.stock_meta (
  id integer primary key default 1 check (id = 1),
  source_filename text,
  row_count integer not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.stock_onhand enable row level security;
alter table public.stock_meta enable row level security;
revoke all on public.stock_onhand, public.stock_meta from public, anon, authenticated;
grant select on public.stock_onhand, public.stock_meta to anon, authenticated;
drop policy if exists stock_onhand_read on public.stock_onhand;
create policy stock_onhand_read on public.stock_onhand for select to anon, authenticated using (true);
drop policy if exists stock_meta_read on public.stock_meta;
create policy stock_meta_read on public.stock_meta for select to anon, authenticated using (true);

create or replace function public.replace_stock_onhand(p_filename text, p_rows jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  filename text := regexp_replace(p_filename, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  imported_at timestamptz;
  imported_count integer;
begin
  if not public.is_catalog_admin() then
    raise exception 'Akses admin diperlukan.' using errcode = '42501';
  end if;
  if filename is null or filename = '' then
    raise exception 'Nama file sumber wajib diisi.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Data stok harus berupa array.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) = 0 then
    raise exception 'Data stok tidak boleh kosong.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) as entry(item)
    where jsonb_typeof(item -> 'stock_code') is distinct from 'string'
       or jsonb_typeof(item -> 'stock_name') is distinct from 'string'
       or jsonb_typeof(item -> 'brand_name') is distinct from 'string'
       or jsonb_typeof(item -> 'pack_name') is distinct from 'string'
       or (item ->> 'stock_code') !~ '[^[:space:]]'
       or (item ->> 'stock_name') !~ '[^[:space:]]'
       or (item ->> 'brand_name') !~ '[^[:space:]]'
       or (item ->> 'pack_name') !~ '[^[:space:]]'
       or case when jsonb_typeof(item -> 'onhand') = 'number' then
            (item ->> 'onhand')::numeric not between 0 and 999999999999.99
            or trunc((item ->> 'onhand')::numeric, 2) <> (item ->> 'onhand')::numeric
          else true end
  ) then
    raise exception 'Ada baris stok dengan kolom wajib atau jumlah onhand yang tidak valid.' using errcode = '22023';
  end if;

  -- Serialize replacements, including when the table is empty. Readers can continue.
  lock table public.stock_onhand in share row exclusive mode;
  imported_at := clock_timestamp();

  delete from public.stock_onhand;
  insert into public.stock_onhand (stock_code, stock_name, brand_name, pack_name, onhand, updated_at)
  select regexp_replace(r.stock_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
         regexp_replace(r.stock_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
         regexp_replace(r.brand_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
         regexp_replace(r.pack_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
         r.onhand, imported_at
  from jsonb_to_recordset(p_rows) as r(
    stock_code text, stock_name text, brand_name text, pack_name text, onhand numeric
  );
  get diagnostics imported_count = row_count;

  insert into public.stock_meta (id, source_filename, row_count, updated_at, updated_by)
  values (1, filename, imported_count, imported_at, auth.uid())
  on conflict (id) do update set source_filename = excluded.source_filename,
    row_count = excluded.row_count, updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  insert into public.sync_logs (source_filename, status, started_at, finished_at, actor_id, rows_processed)
  values ('[STOK] ' || filename, 'succeeded', imported_at, clock_timestamp(), auth.uid(), imported_count);
end;
$$;

revoke all on function public.replace_stock_onhand(text, jsonb) from public, anon, authenticated;
grant execute on function public.replace_stock_onhand(text, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
