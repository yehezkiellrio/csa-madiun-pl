import "server-only";
import { createClient } from "./supabase/server";
import type { ProductWithTiers, PromoSummary } from "./types";

async function pages<T>(
  read: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length);
    if (error || !data) throw new Error("Gagal memuat data katalog");
    rows.push(...data);
    if (data.length === 0) return rows;
  }
}
export async function products(sku?: string) {
  const db = await createClient("readonly");
  return pages<ProductWithTiers>((offset) => {
    let query = db
      .from("products")
      .select("*, price_tiers(*)")
      .eq("is_active", true)
      .eq("price_tiers.is_active", true)
      .order("tier_order", { referencedTable: "price_tiers" })
      .order("brand")
      .order("sku_code");
    if (sku !== undefined) query = query.eq("sku_code", sku);
    return query.range(offset, offset + 199);
  });
}
export async function summaries() {
  const db = await createClient("readonly");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  return pages<PromoSummary>((offset) =>
    db
      .from("promo_summaries")
      .select("*")
      .eq("is_active", true)
      .or("valid_from.is.null,valid_from.lte." + today)
      .or("valid_until.is.null,valid_until.gte." + today)
      .order("brand")
      .order("promo_code")
      .range(offset, offset + 199),
  );
}
