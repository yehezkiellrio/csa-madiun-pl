-- Apply after schema.sql. Catalog rows become visible together when the final transaction commits.
begin;
create table if not exists csa_private.catalog_batches (
 job uuid not null references public.sync_logs(id) on delete cascade,
 part integer not null check(part>=0),
 dest text not null check(dest in ('products','price_tiers','promo_summaries')),
 changes jsonb not null,
 primary key(job,part)
);
revoke all on csa_private.catalog_batches from public,anon,authenticated;

create or replace function public.stage_catalog_batch(job uuid,part integer,dest text,changes jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_catalog_admin() then raise exception 'Akses ditolak'; end if;
 perform 1 from public.sync_logs s where s.id=job and s.actor_id=auth.uid() and s.status='running' for update;
 if not found then raise exception 'Sync sudah ditutup'; end if;
 if jsonb_typeof(changes)<>'array' or jsonb_array_length(changes) not between 1 and 100 then raise exception 'Batch tidak valid'; end if;
 insert into csa_private.catalog_batches values(job,part,dest,changes)
 on conflict on constraint catalog_batches_pkey do nothing;
end $$;

create or replace function public.finish_catalog_sync(job uuid,expected integer) returns text
language plpgsql security definer set search_path='' as $$
declare b record; state text; n integer:=0; msg text;
begin
 if not public.is_catalog_admin() then raise exception 'Akses ditolak'; end if;
 select status::text into strict state from public.sync_logs s where s.id=job and s.actor_id=auth.uid() for update;
 if state='succeeded' then return 'OK'; end if;
 if state<>'running' then return 'Sync sudah ditutup'; end if;
 begin
   if expected<=0 or (select count(*) from csa_private.catalog_batches x where x.job=finish_catalog_sync.job)<>expected
    then raise exception 'Batch belum lengkap'; end if;
   lock table public.products,public.price_tiers,public.promo_summaries in share row exclusive mode;
   for b in select * from csa_private.catalog_batches x where x.job=finish_catalog_sync.job
       order by case x.dest when 'products' then 1 when 'price_tiers' then 2 else 3 end, x.part loop
      if b.dest = 'products' then
        if exists (
          select from jsonb_array_elements(b.changes) item
          left join public.products target on to_jsonb(target.sku_code) = item->'after'->'sku_code'
          where coalesce(to_jsonb(target) - 'id','null'::jsonb) is distinct from item->'before'
        ) then raise exception 'Data products berubah sejak preview. Muat ulang workbook.'; end if;
        insert into public.products (sku_code, sku_alias, product_name, division, brand, category, gp_code, brand_report, data_status, last_trx_date, unit, conversion_factor, conversion_unit, packaging_info, base_pricelist, reg_discount_formula, promo_price, promo_discount_formula, promo_min_qty, promo_bonus_text, promo_valid_until, image_path, is_active)
          select r.sku_code, r.sku_alias, r.product_name, r.division, r.brand, r.category, r.gp_code, r.brand_report, r.data_status, r.last_trx_date, r.unit, r.conversion_factor, r.conversion_unit, r.packaging_info, r.base_pricelist, r.reg_discount_formula, r.promo_price, r.promo_discount_formula, r.promo_min_qty, r.promo_bonus_text, r.promo_valid_until, r.image_path, r.is_active from jsonb_array_elements(b.changes) item
          cross join lateral jsonb_populate_record(null::public.products,item->'after') r
          on conflict (sku_code) do update set
            sku_alias=excluded.sku_alias,
            product_name=excluded.product_name,
            division=excluded.division,
            brand=excluded.brand,
            category=excluded.category,
            gp_code=excluded.gp_code,
            brand_report=excluded.brand_report,
            data_status=excluded.data_status,
            last_trx_date=excluded.last_trx_date,
            unit=excluded.unit,
            conversion_factor=excluded.conversion_factor,
            conversion_unit=excluded.conversion_unit,
            packaging_info=excluded.packaging_info,
            base_pricelist=excluded.base_pricelist,
            reg_discount_formula=excluded.reg_discount_formula,
            promo_price=excluded.promo_price,
            promo_discount_formula=excluded.promo_discount_formula,
            promo_min_qty=excluded.promo_min_qty,
            promo_bonus_text=excluded.promo_bonus_text,
            promo_valid_until=excluded.promo_valid_until,
            image_path=excluded.image_path,
            is_active=excluded.is_active;
      end if;
      if b.dest = 'price_tiers' then
        if exists (
          select from jsonb_array_elements(b.changes) item
          left join public.price_tiers target on to_jsonb(target.sku_code) = item->'after'->'sku_code' and to_jsonb(target.tier_order) = item->'after'->'tier_order'
          where coalesce(to_jsonb(target) - 'id','null'::jsonb) is distinct from item->'before'
        ) then raise exception 'Data price_tiers berubah sejak preview. Muat ulang workbook.'; end if;
        insert into public.price_tiers (sku_code, tier_order, tier_label, min_qty_note, discount_formula, tier_price, tier_converted_price, is_active)
          select r.sku_code, r.tier_order, r.tier_label, r.min_qty_note, r.discount_formula, r.tier_price, r.tier_converted_price, r.is_active from jsonb_array_elements(b.changes) item
          cross join lateral jsonb_populate_record(null::public.price_tiers,item->'after') r
          on conflict (sku_code, tier_order) do update set
            tier_label=excluded.tier_label,
            min_qty_note=excluded.min_qty_note,
            discount_formula=excluded.discount_formula,
            tier_price=excluded.tier_price,
            tier_converted_price=excluded.tier_converted_price,
            is_active=excluded.is_active;
      end if;
      if b.dest = 'promo_summaries' then
        if exists (
          select from jsonb_array_elements(b.changes) item
          left join public.promo_summaries target on to_jsonb(target.promo_code) = item->'after'->'promo_code'
          where coalesce(to_jsonb(target) - 'id','null'::jsonb) is distinct from item->'before'
        ) then raise exception 'Data promo_summaries berubah sejak preview. Muat ulang workbook.'; end if;
        insert into public.promo_summaries (promo_code, division, brand, program_title, promo_summary, min_order_note, bonus_note, valid_from, valid_until, is_active)
          select r.promo_code, r.division, r.brand, r.program_title, r.promo_summary, r.min_order_note, r.bonus_note, r.valid_from, r.valid_until, r.is_active from jsonb_array_elements(b.changes) item
          cross join lateral jsonb_populate_record(null::public.promo_summaries,item->'after') r
          on conflict (promo_code) do update set
            division=excluded.division,
            brand=excluded.brand,
            program_title=excluded.program_title,
            promo_summary=excluded.promo_summary,
            min_order_note=excluded.min_order_note,
            bonus_note=excluded.bonus_note,
            valid_from=excluded.valid_from,
            valid_until=excluded.valid_until,
            is_active=excluded.is_active;
      end if;
      n:=n+jsonb_array_length(b.changes);
   end loop;
   update public.sync_logs set status='succeeded',rows_processed=n,finished_at=clock_timestamp() where id=job;
 exception when others then
   msg:=sqlerrm;
   update public.sync_logs set status='failed',error_message=msg,rows_processed=0,finished_at=clock_timestamp() where id=job;
 end;
 delete from csa_private.catalog_batches x where x.job=finish_catalog_sync.job;
 return coalesce(msg,'OK');
end $$;

create or replace function public.remove_catalog_demo() returns void
language plpgsql security invoker set search_path='' as $$
begin
 if not public.is_catalog_admin() then raise exception 'Akses ditolak'; end if;
 delete from public.products where sku_code like 'DEMO-%';
 delete from public.promo_summaries where promo_code like 'DEMO-%';
end $$;

create or replace function csa_private.clear_closed_batches() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from csa_private.catalog_batches where job=new.id;
 return new;
end $$;
drop trigger if exists csa_sync_closed on public.sync_logs;
create trigger csa_sync_closed after update of status on public.sync_logs for each row when (new.status <> 'running') execute function csa_private.clear_closed_batches();

revoke all on function public.stage_catalog_batch(uuid,integer,text,jsonb),public.finish_catalog_sync(uuid,integer),public.remove_catalog_demo() from public,anon;
grant execute on function public.stage_catalog_batch(uuid,integer,text,jsonb),public.finish_catalog_sync(uuid,integer),public.remove_catalog_demo() to authenticated;
commit;
