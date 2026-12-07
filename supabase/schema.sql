-- Initial migration for a fresh Supabase project. Run once as postgres.
begin;
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
set local search_path = public, extensions, pg_catalog;

create schema csa_private;
revoke all on schema csa_private from public, anon, authenticated;
create table csa_private.administrator (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
revoke all on csa_private.administrator from public, anon, authenticated;
create function public.is_catalog_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from csa_private.administrator where user_id = (select auth.uid()))
$$;
revoke all on function public.is_catalog_admin() from public, anon;
grant execute on function public.is_catalog_admin() to authenticated;

create type public.division_code as enum ('D1','D2','D3','Lain');
create type public.product_status as enum ('PL Resmi','Promo Aktif','Ref. Trx');
create type public.sync_status as enum ('running','succeeded','failed');
create function csa_private.valid_formula(f text) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare token text;
begin
  if length(f) > 128 or f !~ '^[ ]*[0-9]{1,3}([.,][0-9]{1,4})?[ ]*%?[ ]*([+][ ]*[0-9]{1,3}([.,][0-9]{1,4})?[ ]*%?[ ]*)*$' then return false; end if;
  foreach token in array string_to_array(f, '+') loop
    if translate(token, ', %', '.')::numeric > 100 then return false; end if;
  end loop;
  return true;
end $$;

create table public.products (
  sku_code text primary key check (sku_code <> '' and sku_code = btrim(sku_code)),
  sku_alias text,
  product_name text not null check (btrim(product_name) <> ''),
  division public.division_code not null,
  brand text not null check (btrim(brand) <> ''),
  category text not null check (btrim(category) <> ''),
  gp_code text,
  brand_report text,
  data_status public.product_status not null,
  last_trx_date date,
  unit text not null check (btrim(unit) <> ''),
  conversion_factor numeric(12,6) check (conversion_factor > 0 and conversion_factor <> 'NaN'),
  conversion_unit text check (btrim(conversion_unit) <> ''),
  packaging_info text,
  base_pricelist numeric(14,2) not null check (base_pricelist >= 0 and base_pricelist <> 'NaN'),
  reg_discount_formula text check (csa_private.valid_formula(reg_discount_formula)),
  promo_price numeric(14,2) check (promo_price >= 0 and promo_price <> 'NaN'),
  promo_discount_formula text check (csa_private.valid_formula(promo_discount_formula)),
  promo_min_qty text,
  promo_bonus_text text,
  promo_valid_until date,
  image_path text,
  is_active boolean not null default true,
  check ((conversion_unit is null) = (conversion_factor is null)),
  check (data_status <> 'Ref. Trx' or last_trx_date is not null)
);
create table public.price_tiers (
  id uuid primary key default gen_random_uuid(),
  sku_code text not null references public.products(sku_code) on update cascade on delete cascade,
  tier_order integer not null check (tier_order >= 0),
  tier_label text not null check (btrim(tier_label) <> ''),
  min_qty_note text,
  discount_formula text check (csa_private.valid_formula(discount_formula)),
  tier_price numeric(14,2) check (tier_price >= 0 and tier_price <> 'NaN'),
  tier_converted_price numeric(14,2) check (tier_converted_price >= 0 and tier_converted_price <> 'NaN'),
  is_active boolean not null default true,
  unique (sku_code, tier_order),
  check (num_nonnulls(discount_formula, tier_price, tier_converted_price) > 0)
);
create table public.promo_summaries (
  id uuid primary key default gen_random_uuid(),
  promo_code text not null unique check (promo_code <> '' and promo_code = btrim(promo_code)),
  division public.division_code not null,
  brand text not null check (btrim(brand) <> ''),
  program_title text not null check (btrim(program_title) <> ''),
  promo_summary text not null,
  min_order_note text,
  bonus_note text,
  valid_from date,
  valid_until date,
  is_active boolean not null default true,
  check (valid_from <= valid_until)
);
create table public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  source_filename text not null,
  status public.sync_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  actor_id uuid default auth.uid() references auth.users(id) on delete set null,
  rows_processed integer not null default 0 check (rows_processed >= 0),
  error_message text,
  check ((status = 'running') = (finished_at is null)),
  check (finished_at >= started_at)
);

create index products_division_idx on public.products (division) where is_active;
create index products_brand_idx on public.products (brand) where is_active;
create index products_category_idx on public.products (category) where is_active;
create index products_data_status_idx on public.products (data_status) where is_active;
create index products_sku_code_search on public.products using gin (sku_code gin_trgm_ops) where is_active;
create index products_sku_alias_search on public.products using gin (sku_alias gin_trgm_ops) where is_active;
create index products_product_name_search on public.products using gin (product_name gin_trgm_ops) where is_active;
create index products_brand_search on public.products using gin (brand gin_trgm_ops) where is_active;
create index summaries_brand on public.promo_summaries (brand) where is_active;
create index summaries_division on public.promo_summaries (division, valid_until) where is_active;
create index sync_logs_recent on public.sync_logs (started_at desc);

alter table public.products enable row level security;
revoke all on public.products from public, anon, authenticated;
grant select, insert, update, delete on public.products to authenticated;
create policy admin_access on public.products for all to authenticated
  using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()));
alter table public.promo_summaries enable row level security;
revoke all on public.promo_summaries from public, anon, authenticated;
grant select, insert, update, delete on public.promo_summaries to authenticated;
create policy admin_access on public.promo_summaries for all to authenticated
  using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()));
alter table public.price_tiers enable row level security;
revoke all on public.price_tiers from public, anon, authenticated;
grant select, insert, update, delete on public.price_tiers to authenticated;
create policy admin_access on public.price_tiers for all to authenticated
  using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()));
alter table public.sync_logs enable row level security;
revoke all on public.sync_logs from public, anon, authenticated;
grant select, insert, update, delete on public.sync_logs to authenticated;
create policy admin_access on public.sync_logs for all to authenticated
  using ((select public.is_catalog_admin())) with check ((select public.is_catalog_admin()));
grant select on public.products, public.price_tiers, public.promo_summaries to anon;
create policy catalog_read on public.products for select to anon, authenticated using (is_active);
create policy tier_read on public.price_tiers for select to anon, authenticated using (
  is_active and exists (select 1 from public.products p where p.sku_code = price_tiers.sku_code and p.is_active)
);
create policy summary_read on public.promo_summaries for select to anon, authenticated using (
  is_active and (valid_from is null or valid_from <= (now() at time zone 'Asia/Jakarta')::date)
  and (valid_until is null or valid_until >= (now() at time zone 'Asia/Jakarta')::date)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy csa_image_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy csa_image_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_catalog_admin()));
create policy csa_image_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (select public.is_catalog_admin()))
  with check (bucket_id = 'product-images' and (select public.is_catalog_admin()));
create policy csa_image_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select public.is_catalog_admin()));
commit;
