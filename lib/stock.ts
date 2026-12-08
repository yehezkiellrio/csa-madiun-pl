import type { Database } from "./types";

export type StockItem = {
  stock_code: string;
  stock_name: string;
  brand_name: string;
  pack_name: string;
  onhand: number;
  updated_at: string;
};

export type StockMeta = {
  id: number;
  source_filename: string | null;
  row_count: number;
  updated_at: string;
  updated_by: string | null;
};

export type StockInput = Omit<StockItem, "updated_at">;
export type StockSummary = Pick<
  StockMeta,
  "source_filename" | "row_count" | "updated_at"
>;
export const stockMetaColumns = "source_filename,row_count,updated_at";

type StockTable<Row, Insert> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Row>;
  Relationships: [];
};

export type StockDB = {
  public: Database["public"] & {
    Tables: {
      stock_onhand: StockTable<StockItem, StockInput & { updated_at?: string }>;
      stock_meta: StockTable<StockMeta, Partial<StockMeta>>;
    };
    Functions: {
      replace_stock_onhand: {
        Args: { p_filename: string; p_rows: StockInput[] };
        Returns: undefined;
      };
    };
  };
};

export const stockNumber = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});
export const stockNameOrder = new Intl.Collator("id-ID", {
  numeric: true,
  sensitivity: "base",
});

const wib = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function stockStamp(timestamp: string) {
  return wib.format(new Date(timestamp)) + " WIB";
}
