import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import { exportBook, inspect } from "../lib/admin/workbook";
import type { Snapshot } from "../lib/admin/data";
import { matchPhotos } from "../lib/admin/photos";
const data: Snapshot = {
  products: [
    {
      sku_code: "0001",
      sku_alias: "GR60A/GR60B",
      product_name: "Granit",
      division: "D2",
      gp_code: null,
      brand_report: null,
      brand: "Salvadore",
      category: "60x60",
      data_status: "PL Resmi",
      last_trx_date: null,
      unit: "m2",
      conversion_factor: 1.44,
      conversion_unit: "Dus",
      packaging_info: "4 keping",
      base_pricelist: 79500,
      reg_discount_formula: "7,5",
      promo_price: null,
      promo_discount_formula: null,
      promo_min_qty: null,
      promo_bonus_text: null,
      promo_valid_until: null,
      image_path: null,
      is_active: true,
    },
  ],
  promo_summaries: [],
  price_tiers: [],
  logs: [],
};
function roundtrip() {
  return XLSX.read(
    XLSX.write(exportBook(data), { type: "buffer", bookType: "xlsx" }),
    { type: "buffer", cellNF: true },
  );
}
function cell(book: XLSX.WorkBook, field: string) {
  const ws = book.Sheets.PRODUCTS;
  const headers = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 })[0];
  return XLSX.utils.encode_cell({ c: headers.indexOf(field), r: 1 });
}
test("round trip preserves zero-prefixed SKU, price, discount and m² per Dus", () => {
  const b = roundtrip();
  assert.deepEqual(b.SheetNames, [
    "BRAND_PROMO_SUMMARY",
    "PRODUCTS",
    "PRICE_TIERS",
  ]);
  const p = inspect(b, data);
  assert.deepEqual(p.errors, []);
  assert.equal(p.stats.products.same, 1);
});
test("diff distinguishes new records, changes and identical rows", () => {
  const b = roundtrip();
  b.Sheets.PRODUCTS[cell(b, "base_pricelist")] = { t: "n", v: 80500 };
  const p = inspect(b, data);
  assert.equal(p.stats.products.edited, 1);
  assert.equal(p.changes.products[0].before?.base_pricelist, 79500);
  assert.equal(inspect(b, { ...data, products: [] }).stats.products.added, 1);
});
test("invalid dates, formulas, division and missing headers give sheet-level or row-level diagnostics", () => {
  for (const [k, v] of [
    ["division", "D7"],
    ["reg_discount_formula", "45++10"],
    ["last_trx_date", "2026-02-30"],
  ]) {
    const b = roundtrip();
    b.Sheets.PRODUCTS[cell(b, k)] = { t: "s", v };
    assert.match(inspect(b, data).errors[0], /PRODUCTS · baris 2/);
  }
  const b = roundtrip();
  delete b.Sheets.PRODUCTS.A1;
  assert.match(inspect(b, data).errors[0], /baris 1/);
});
test("Excel percentage cell retains discount percentage and empty optional value clears it", () => {
  const b = roundtrip();
  b.Sheets.PRODUCTS[cell(b, "reg_discount_formula")] = {
    t: "n",
    v: 0.075,
    z: "0.0%",
  };
  assert.equal(
    inspect(b, data).changes.products[0].after.reg_discount_formula,
    "7.5%",
  );
  delete b.Sheets.PRODUCTS[cell(b, "reg_discount_formula")];
  assert.equal(
    inspect(b, data).changes.products[0].after.reg_discount_formula,
    null,
  );
});
test("photo matching detects trimmed aliases, missing, ambiguous and duplicate files", () => {
  const [p] = data.products;
  assert.equal(matchPhotos([" gr60B .jpg"], [p])[0].product, p);
  assert.equal(matchPhotos(["unknown.png"], [p])[0].status, "Tidak Ditemukan");
  assert.equal(
    matchPhotos(["gr60a.png"], [p, { ...p, sku_code: "Other" }])[0].product,
    null,
  );
  assert.ok(
    matchPhotos(["0001.jpg", "GR60A.png"], [p]).every((r) => !r.product),
  );
});
