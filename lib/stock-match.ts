import type { StockItem } from "./stock";
import type { ProductWithTiers } from "./types";

const exactKey = (code: string) => code.trim().toUpperCase();

function normalizedKey(code: string) {
  const compact = exactKey(code)
    .replace(/[\s_/-]+EXP$/, "")
    .replace(/[\s_/-]+/g, "");
  // Remove the unit on mortar weight variants, preserving the weight itself.
  return /^MU\d{3}[A-Z]*\d+KG$/.test(compact) ? compact.slice(0, -2) : compact;
}

type Index = Map<string, ProductWithTiers | null>;

function add(index: Index, key: string, product: ProductWithTiers) {
  if (!key) return;
  if (!index.has(key)) index.set(key, product);
  else if (index.get(key)?.sku_code !== product.sku_code) index.set(key, null);
}

export function buildStockMatcher(products: readonly ProductWithTiers[] = []) {
  const exact: Index = new Map();
  const normalized: Index = new Map();
  for (const product of products) {
    if (!product.is_active) continue;
    for (const code of [
      product.sku_code,
      ...(product.sku_alias?.split("/") ?? []),
    ]) {
      add(exact, exactKey(code), product);
      add(normalized, normalizedKey(code), product);
    }
  }
  return ({ stock_code }: StockItem) => {
    const key = exactKey(stock_code);
    if (exact.has(key)) return exact.get(key);
    return normalized.get(normalizedKey(key));
  };
}

const generic =
  /^(?:\d+(?:[.,x×]\d+)*|dus|pcs|buah|kg|gr|gram|sak|box|unit|pak|pack|lembar|mm|cm|m|lt|liter|exp)$/i;

export function stockSearch({ stock_name, brand_name, stock_code }: StockItem) {
  const words = (value: string) =>
    (value.match(/[\p{L}\p{N}]+(?:[-][\p{L}\p{N}]+)*/gu) ?? []).filter(
      (word) => word.length > 1 && !generic.test(word),
    );
  const keywords = new Map<string, string>();
  for (const word of [...words(stock_name), ...words(brand_name)]) {
    if (!keywords.has(word.toLowerCase()))
      keywords.set(word.toLowerCase(), word);
    if (keywords.size === 2) break;
  }
  return [...keywords.values()].join(" ") || stock_code.trim();
}
