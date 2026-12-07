import * as XLSX from "xlsx";
import { applyCascadingDiscount } from "../pricing";
import type { Snapshot, Table, Row, Change } from "./data";
export const order: Table[] = ["products", "price_tiers", "promo_summaries"];
export const sheets = {
  products: "PRODUCTS",
  price_tiers: "PRICE_TIERS",
  promo_summaries: "BRAND_PROMO_SUMMARY",
};
const columns = {
  products:
    "sku_code sku_alias product_name division brand category gp_code brand_report data_status last_trx_date unit conversion_factor conversion_unit packaging_info base_pricelist reg_discount_formula promo_price promo_discount_formula promo_min_qty promo_bonus_text promo_valid_until image_path is_active",
  price_tiers:
    "sku_code tier_order tier_label min_qty_note discount_formula tier_price tier_converted_price is_active",
  promo_summaries:
    "promo_code division brand program_title promo_summary min_order_note bonus_note valid_from valid_until is_active",
};
const required = {
  products:
    "sku_code product_name division brand category data_status unit base_pricelist",
  price_tiers: "sku_code tier_order tier_label",
  promo_summaries: "promo_code division brand program_title promo_summary",
};
const numbers = new Set(
  "base_pricelist promo_price tier_price tier_converted_price tier_order conversion_factor".split(
    " ",
  ),
);
const dates = new Set(
  "valid_from valid_until promo_valid_until last_trx_date".split(" "),
);
export const rowKey = (t: Table, r: Row) =>
  JSON.stringify(
    t === "price_tiers"
      ? [r.sku_code, r.tier_order]
      : [t === "products" ? r.sku_code : r.promo_code],
  );
function project(table: Table, obj: object) {
  const r = obj as Row;
  return Object.fromEntries(
    columns[table].split(" ").map((k) => [k, r[k] ?? null]),
  ) as Row;
}
export function exportBook(data: Snapshot) {
  const book = XLSX.utils.book_new();
  for (const t of ["promo_summaries", "products", "price_tiers"] as const) {
    const fields = columns[t].split(" ");
    const values = data[t]
      .filter((r) => r.is_active)
      .map((r) => fields.map((k) => (r as unknown as Row)[k]));
    const sheet = XLSX.utils.aoa_to_sheet([fields, ...values]);
    sheet["!cols"] = fields.map((k) => ({ wch: Math.max(15, k.length + 3) }));
    sheet["!autofilter"] = { ref: sheet["!ref"]! };
    XLSX.utils.book_append_sheet(book, sheet, sheets[t]);
  }
  return book;
}
function fail(message: string): never {
  throw Error(message);
}
function value(k: string, v: unknown, epoch1904: boolean): Row[string] {
  if (v == null || String(v).trim() === "") return null;
  const s = String(v).trim();
  if (k === "is_active") {
    if (/^(true|1)$/i.test(s)) return true;
    if (/^(false|0)$/i.test(s)) return false;
    fail("gunakan TRUE/FALSE");
  }
  if (numbers.has(k)) {
    if (!/^\d+(?:[.,]\d+)?$/.test(s))
      fail("angka nonnegatif tanpa pemisah ribuan diperlukan");
    const n = Number(s.replace(",", ".")),
      scale = k === "tier_order" ? 0 : k === "conversion_factor" ? 6 : 2;
    if (
      (s.split(/[.,]/)[1]?.replace(/0+$/, "").length ?? 0) > scale ||
      !Number.isFinite(n) ||
      n >
        (k === "tier_order"
          ? 2147483647
          : k === "conversion_factor"
            ? 999999.999999
            : 999999999999.99)
    )
      fail("angka di luar presisi kolom");
    if (k === "conversion_factor" && n <= 0) fail("harus lebih dari nol");
    return n;
  }
  if (dates.has(k)) {
    let iso = s;
    if (typeof v === "number") {
      const d = XLSX.SSF.parse_date_code(v, { date1904: epoch1904 });
      if (!d || !Number.isInteger(v)) fail("tanggal Excel tidak valid");
      iso = [
        String(d.y).padStart(4, "0"),
        String(d.m).padStart(2, "0"),
        String(d.d).padStart(2, "0"),
      ].join("-");
    }
    const day = new Date(iso + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
      !Number.isFinite(day.valueOf()) ||
      day.toISOString().slice(0, 10) !== iso
    )
      fail("gunakan tanggal Excel atau YYYY-MM-DD");
    return iso;
  }
  if (k.endsWith("formula")) {
    applyCascadingDiscount(100, s);
    return s;
  }
  if (k === "division" && !["D1", "D2", "D3", "Lain"].includes(s))
    fail("divisi tidak dikenal");
  if (
    k === "data_status" &&
    !["PL Resmi", "Promo Aktif", "Ref. Trx"].includes(s)
  )
    fail("status tidak dikenal");
  if (typeof v !== "string") fail("gunakan sel teks");
  return s;
}
export type Preview = {
  errors: string[];
  stats: Record<
    Table,
    { valid: number; added: number; edited: number; same: number }
  >;
  changes: Record<Table, Change[]>;
};
export function inspect(book: XLSX.WorkBook, data: Snapshot): Preview {
  const changes: Preview["changes"] = {
    products: [],
    price_tiers: [],
    promo_summaries: [],
  };
  const count = () => ({ valid: 0, added: 0, edited: 0, same: 0 });
  const stats = {
    products: count(),
    price_tiers: count(),
    promo_summaries: count(),
  };
  const errors: string[] = [],
    parents = new Set(data.products.map((p) => p.sku_code));
  for (const t of order) {
    const name = sheets[t],
      ws = book.Sheets[name],
      cols = columns[t].split(" "),
      must = required[t].split(" ");
    if (!ws || !ws["!ref"]) {
      errors.push(name + " · sheet atau header tidak tersedia");
      continue;
    }
    const range = XLSX.utils.decode_range(ws["!ref"]);
    if (range.e.c > 255 || range.e.r > 100000) {
      errors.push(name + " · rentang sheet terlalu besar");
      continue;
    }
    const headers = Array.from({ length: range.e.c + 1 }, (_, i) =>
      String(ws[XLSX.utils.encode_cell({ r: 0, c: i })]?.v ?? "").trim(),
    );
    const missing = must.filter((k) => !headers.includes(k));
    const used = headers.filter((h) => cols.includes(h));
    if (missing.length || new Set(used).size !== used.length) {
      errors.push(
        name +
          " · baris 1: header wajib hilang / duplikat " +
          missing.join(", "),
      );
      continue;
    }
    const indexed = new Map(
        data[t].map((obj) => {
          const row = project(t, obj);
          return [rowKey(t, row), row];
        }),
      ),
      seen = new Set<string>();
    for (let r = 1; r <= range.e.r; r++) {
      try {
        const cells = headers.map(
          (_, c) => ws[XLSX.utils.encode_cell({ r, c })],
        );
        if (cells.every((c) => !c || c.v == null || c.v === "")) continue;
        const parsed: Row = {};
        headers.forEach((k, i) => {
          if (!cols.includes(k)) return;
          try {
            const c = cells[i];
            if (c?.f || c?.t === "e")
              fail("gunakan nilai, bukan formula Excel atau error");
            parsed[k] = value(
              k,
              k.endsWith("formula") &&
                typeof c?.v === "number" &&
                typeof c.z === "string" &&
                c.z.includes("%")
                ? String(Number((c.v * 100).toFixed(8))) + "%"
                : c?.v,
              !!book.Workbook?.WBProps?.date1904,
            );
          } catch (e) {
            fail(k + " · " + (e as Error).message);
          }
        });
        const key = rowKey(t, parsed),
          before = indexed.get(key) ?? null;
        const after: Row = {
          ...project(t, {}),
          is_active: true,
          ...before,
          ...parsed,
        };
        for (const k of must) if (after[k] === null) fail(k + " wajib diisi");
        if (after.is_active === null) fail("is_active wajib TRUE/FALSE");
        if (seen.has(key)) fail("kunci duplikat");
        seen.add(key);
        if (t === "products") {
          if (
            (after.conversion_factor === null) !==
            (after.conversion_unit === null)
          )
            fail("konversi perlu faktor dan satuan");
          if (after.data_status === "Ref. Trx" && !after.last_trx_date)
            fail("Ref. Trx memerlukan last_trx_date");
          parents.add(String(after.sku_code));
        }
        if (t === "price_tiers") {
          if (!parents.has(String(after.sku_code)))
            fail("SKU induk tidak ditemukan");
          if (
            [
              after.tier_price,
              after.tier_converted_price,
              after.discount_formula,
            ].every((x) => x === null)
          )
            fail("isi minimal satu harga atau diskon");
        }
        if (
          t === "promo_summaries" &&
          after.valid_from &&
          after.valid_until &&
          after.valid_from > after.valid_until
        )
          fail("periode terbalik");
        stats[t].valid++;
        if (before && cols.every((k) => before[k] === after[k]))
          stats[t].same++;
        else {
          stats[t][before ? "edited" : "added"]++;
          changes[t].push({ before, after });
        }
      } catch (e) {
        errors.push(name + " · baris " + (r + 1) + ": " + (e as Error).message);
      }
    }
  }
  return { errors, stats, changes };
}
