import { createClient } from "../supabase/client";
import type {
  Product,
  PriceTier,
  PromoSummary,
  SyncLog,
  Database,
} from "../types";
import type { SupabaseClient } from "@supabase/supabase-js";
export type Snapshot = {
  products: Product[];
  price_tiers: PriceTier[];
  promo_summaries: PromoSummary[];
  logs: SyncLog[];
};
export type Table = "products" | "price_tiers" | "promo_summaries";
export type Row = Record<string, string | number | boolean | null>;
export type Change = { before: Row | null; after: Row };
type Phase3DB = {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Database["public"]["Functions"] & {
      stage_catalog_batch: {
        Args: { job: string; part: number; dest: string; changes: Change[] };
        Returns: undefined;
      };
      finish_catalog_sync: {
        Args: { job: string; expected: number };
        Returns: string;
      };
      remove_catalog_demo: { Args: Record<never, never>; Returns: undefined };
    };
  };
};
export const adminClient = () =>
  createClient() as unknown as SupabaseClient<Phase3DB>;
export async function snapshot(): Promise<Snapshot> {
  const db = adminClient();
  async function all<T extends Table>(table: T, order: string) {
    const rows: Database["public"]["Tables"][T]["Row"][] = [];
    for (;;) {
      const { data, error } = await db
        .from(table)
        .select("*")
        .order(order)
        .range(rows.length, rows.length + 499);
      if (error) throw error;
      if (!data?.length) return rows;
      rows.push(...(data as unknown as typeof rows));
    }
  }
  const [products, price_tiers, promo_summaries, logs] = await Promise.all([
    all("products", "sku_code"),
    all("price_tiers", "id"),
    all("promo_summaries", "promo_code"),
    db
      .from("sync_logs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(10)
      .throwOnError(),
  ]);
  return { products, price_tiers, promo_summaries, logs: logs.data ?? [] };
}
export const reason = (err: unknown) =>
  typeof err === "object" && err && "message" in err
    ? String(err.message)
    : "Operasi gagal. Periksa koneksi.";
