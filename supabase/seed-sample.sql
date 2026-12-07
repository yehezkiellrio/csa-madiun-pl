-- Data ilustrasi khusus pengujian. Kode DEMO terpisah dari SKU operasional.
begin;
insert into public.products (
  sku_code, sku_alias, product_name, division, brand, category, gp_code, brand_report, data_status, last_trx_date, unit, conversion_factor, conversion_unit, packaging_info, base_pricelist, reg_discount_formula, promo_price, promo_discount_formula, promo_min_qty, promo_bonus_text, promo_valid_until, is_active
) values
  ('DEMO-GR60', 'DEMO-GR60A/DEMO-GR60B', 'Rixo Cream Polos 60×60', 'D2', 'Salvadore', 'Granit 60x60', null, 'SALVADORE', 'PL Resmi', null, 'm2', 1.44, 'Dus', '4 keping / Dus', 84000, null, null, null, null, null, null, true),
  ('DEMO-ED80', null, 'Pintu Panel Eden 80 cm', 'D2', 'Eden', 'Pintu', null, 'EDEN', 'Promo Aktif', null, 'set', null, null, null, 1250000, null, 1100000, null, 'Minimal 1 set', null, current_date + 30, true),
  ('DEMO-V147', null, 'Kloset Duduk V147 White', 'D2', 'Volk', 'Sanitary', null, 'VOLKS', 'Promo Aktif', null, 'pcs', null, null, null, 850000, '7.5', null, '10+2', 'Minimal 10 pcs', 'Beli 10 free 1 V147 White', current_date + 30, true),
  ('DEMO-MU400', null, 'MU-400 Perekat Keramik 25 kg', 'D3', 'Mortar Utama', 'Perekat keramik', 'GP0029', 'CMU', 'PL Resmi', null, 'zak', null, null, '25 kg / zak', 85000, null, null, null, null, null, null, true),
  ('DEMO-ACE2', null, 'Kuas Flat 2 Inci', 'D3', 'ACE Oldfields', 'Alat pengecatan', null, 'OLD', 'PL Resmi', null, 'pcs', 12, 'Inner Box', 'Inner 12 pcs / Master 360 pcs', 16500, '7,5', null, null, null, null, null, true),
  ('DEMO-AR40', null, 'Keramik Lantai Ivory 40×40', 'Lain', 'Arwana', 'Keramik lantai', null, 'ARW', 'Ref. Trx', current_date - 7, 'm2', null, null, null, 49500, null, null, null, null, null, null, true)
on conflict (sku_code) do update set
  sku_alias = excluded.sku_alias,
  product_name = excluded.product_name,
  division = excluded.division,
  brand = excluded.brand,
  category = excluded.category,
  gp_code = excluded.gp_code,
  brand_report = excluded.brand_report,
  data_status = excluded.data_status,
  last_trx_date = excluded.last_trx_date,
  unit = excluded.unit,
  conversion_factor = excluded.conversion_factor,
  conversion_unit = excluded.conversion_unit,
  packaging_info = excluded.packaging_info,
  base_pricelist = excluded.base_pricelist,
  reg_discount_formula = excluded.reg_discount_formula,
  promo_price = excluded.promo_price,
  promo_discount_formula = excluded.promo_discount_formula,
  promo_min_qty = excluded.promo_min_qty,
  promo_bonus_text = excluded.promo_bonus_text,
  promo_valid_until = excluded.promo_valid_until,
  is_active = excluded.is_active;
insert into public.price_tiers (
  sku_code, tier_order, tier_label, min_qty_note, discount_formula, tier_price, tier_converted_price, is_active
) values
  ('DEMO-GR60', 1, '1 Rit', '336 Dus', null, 79500, 114480, true),
  ('DEMO-GR60', 2, 'Volume', 'Lebih dari 100 Dus', null, 82000, 118080, true),
  ('DEMO-GR60', 3, 'End User', null, null, 84000, 120960, true),
  ('DEMO-MU400', 1, 'SO', 'Segmen SO', null, 74500, null, true),
  ('DEMO-MU400', 2, 'Pareto', 'Segmen Pareto', null, 79000, null, true),
  ('DEMO-MU400', 3, 'Retail', 'Segmen Retail', null, 85000, null, true)
on conflict (sku_code, tier_order) do update set
  tier_label = excluded.tier_label,
  min_qty_note = excluded.min_qty_note,
  discount_formula = excluded.discount_formula,
  tier_price = excluded.tier_price,
  tier_converted_price = excluded.tier_converted_price,
  is_active = excluded.is_active;
insert into public.promo_summaries (
  promo_code, division, brand, program_title, promo_summary, min_order_note, bonus_note, valid_from, valid_until, is_active
) values
  ('DEMO-EDEN', 'D2', 'Eden', 'Harga nett pintu panel', 'Pintu Eden 80 cm Rp1.100.000 per set.', 'Minimal 1 set', null, current_date - 1, current_date + 30, true),
  ('DEMO-VOLK', 'D2', 'Volk', 'Program V147 White', 'Diskon bertingkat 10+2 untuk pembelian V147 White.', 'Minimal 10 pcs', 'Beli 10 free 1 V147 White', current_date - 1, current_date + 30, true)
on conflict (promo_code) do update set
  division = excluded.division,
  brand = excluded.brand,
  program_title = excluded.program_title,
  promo_summary = excluded.promo_summary,
  min_order_note = excluded.min_order_note,
  bonus_note = excluded.bonus_note,
  valid_from = excluded.valid_from,
  valid_until = excluded.valid_until,
  is_active = excluded.is_active;
commit;
