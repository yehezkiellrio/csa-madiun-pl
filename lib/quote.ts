import Decimal from "decimal.js";
import { getEffectiveProductPricing, applyCascadingDiscount } from "./pricing";
import { customerName, customerText } from "./customer-text";
import type { PriceTier, ProductWithTiers } from "./types";

export type UnitMode = "base" | "pack";
export type QuoteItem = {
  id: string;
  sku_code: string;
  tier_id: string | null;
  qty: number;
  unit_mode: UnitMode;
  custom_nett?: number | null;
};
export type QuoteInput = Omit<QuoteItem, "id">;
export type SalesProfile = { name: string; phone: string };

const rupiah = (value: Decimal.Value) =>
  new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
const countFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

function decimalText(value: Decimal.Value, decimals: number) {
  const [units, fraction] = new Decimal(value).toFixed(decimals).split(".");
  const suffix = fraction?.replace(/0+$/, "");
  return countFormat.format(BigInt(units)) + (suffix ? "," + suffix : "");
}
export const quoteMoney = (value: Decimal.Value) =>
  "Rp" + decimalText(rupiah(value), 2);
export const quoteCount = (value: Decimal.Value) => decimalText(value, 6);

export function parseQuoteQuantity(text: string) {
  if (!/^\d+(?:[.,]\d+)?$/.test(text.trim())) return null;
  const qty = Number(text.replace(",", "."));
  return Number.isFinite(qty) && qty > 0 && qty <= Number.MAX_SAFE_INTEGER
    ? qty
    : null;
}

const isQty = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value > 0 &&
  value <= Number.MAX_SAFE_INTEGER;
const isPrice = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value * 100 <= Number.MAX_SAFE_INTEGER;

export function readCart(data: unknown): QuoteItem[] {
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  return data.filter((item): item is QuoteItem => {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id ||
      seen.has(item.id) ||
      typeof item.sku_code !== "string" ||
      !item.sku_code ||
      (item.tier_id !== null && typeof item.tier_id !== "string") ||
      !isQty(item.qty) ||
      !["base", "pack"].includes(item.unit_mode) ||
      (item.custom_nett != null && !isPrice(item.custom_nett))
    )
      return false;
    seen.add(item.id);
    return true;
  });
}
export function readProfile(data: unknown): SalesProfile {
  const fields = data as Partial<SalesProfile> | null;
  return {
    name: typeof fields?.name === "string" ? fields.name : "",
    phone: typeof fields?.phone === "string" ? fields.phone : "",
  };
}

export function hasPack(p: ProductWithTiers) {
  return (
    !!p.conversion_unit &&
    p.conversion_factor !== null &&
    p.conversion_factor > 0
  );
}

export function tierPrices(p: ProductWithTiers, tier: PriceTier) {
  const converted = tier.tier_converted_price;
  const factor = hasPack(p) ? p.conversion_factor : null;
  const base =
    tier.tier_price ??
    (tier.discount_formula
      ? applyCascadingDiscount(p.base_pricelist, tier.discount_formula)
      : converted !== null && factor
        ? rupiah(new Decimal(converted).div(factor)).toNumber()
        : null);
  return {
    base,
    pack: factor
      ? (converted ?? (base !== null ? new Decimal(base).mul(factor) : null))
      : null,
  };
}

type QuoteIssue = "product" | "tier" | "pack" | "price";
export type QuoteLine = {
  item: QuoteItem;
  product?: ProductWithTiers;
  issue?: QuoteIssue;
  tier?: PriceTier;
  unit?: string;
  alternateQty?: string;
  nett?: Decimal;
  subtotal?: Decimal;
};
export type PricedQuoteLine = QuoteLine & {
  product: ProductWithTiers;
  unit: string;
  nett: Decimal;
  subtotal: Decimal;
};
export const pricedLine = (line: QuoteLine): line is PricedQuoteLine =>
  line.subtotal !== undefined;

export function calculateQuote(
  items: QuoteItem[],
  products: readonly ProductWithTiers[],
  now: Date,
) {
  const bySku = new Map(products.map((p) => [p.sku_code, p]));
  const lines: QuoteLine[] = items.map((item) => {
    const product = bySku.get(item.sku_code);
    if (!product?.is_active) return { item, issue: "product" };
    const tier = item.tier_id
      ? product.price_tiers.find((t) => t.is_active && t.id === item.tier_id)
      : undefined;
    if (item.tier_id && !tier) return { item, product, issue: "tier" };
    const factor = hasPack(product) ? product.conversion_factor : null;
    if (item.unit_mode === "pack" && !factor)
      return { item, product, issue: "pack" };

    try {
      const q = getEffectiveProductPricing(product, now);
      const prices = tier
        ? tierPrices(product, tier)
        : { base: q.effectiveNett, pack: q.convertedUnitPrice };
      const base = item.custom_nett ?? prices.base;
      if (base === null) return { item, product, issue: "price" };
      const pack =
        factor &&
        (item.custom_nett != null
          ? new Decimal(base).mul(factor)
          : prices.pack);
      const packMode = item.unit_mode === "pack";
      const nett = new Decimal(packMode && pack != null ? pack : base);
      const qty = new Decimal(item.qty);
      const alternateQty = factor
        ? packMode
          ? quoteCount(qty.mul(factor)) +
            " " +
            customerText(product.unit, product)
          : quoteCount(qty.div(factor)) +
            " " +
            customerText(product.conversion_unit, product)
        : undefined;
      return {
        item,
        product,
        tier,
        alternateQty,
        nett,
        unit: packMode ? product.conversion_unit! : product.unit,
        subtotal: rupiah(nett.mul(qty)),
      };
    } catch {
      return { item, product, issue: "price" };
    }
  });
  return {
    lines,
    total: lines.reduce(
      (total, line) => total.plus(line.subtotal ?? 0),
      new Decimal(0),
    ),
  };
}

export function recapQuote(lines: PricedQuoteLine[], grandTotal: Decimal) {
  const items = lines.map(
    ({ item, product, tier, unit, alternateQty, nett, subtotal }, i) => {
      const scheme = customerText(tier?.tier_label, product);
      const qty = quoteCount(item.qty) + " " + customerText(unit, product);
      const conversion = alternateQty
        ? " (" + customerText(alternateQty) + ")"
        : "";
      return [
        `${i + 1}. *${customerName(product)}*`,
        scheme && "   " + scheme,
        `   Qty: ${qty}${conversion} · Nett ${quoteMoney(nett)} / ${customerText(unit, product)}`,
        `   Subtotal: ${quoteMoney(subtotal)}`,
      ]
        .filter(Boolean)
        .join("\n");
    },
  );
  return [
    "*Rekap Penawaran Harga*",
    ...items,
    "",
    "*Total Estimasi: " + quoteMoney(grandTotal) + "*",
  ].join("\n");
}
