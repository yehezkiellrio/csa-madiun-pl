import type { ProductWithTiers } from "./types";

export function cleanPackaging(text?: string | null) {
  return (text ?? "")
    .replace(/(?:\|\s*)?\bRef\s*\.\s*Trx\b[\s\S]*$/i, "")
    .trim();
}

export function customerText(text?: string | null, _product?: ProductWithTiers) {
  return cleanPackaging(text)
    .replace(
      /(?:\b(?:hemat|diskon|disc)\s*[:=]?\s*)?\b\d+(?:[.,]\d+)?\s*%?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*%?)+/gi,
      "",
    )
    .replace(/\b(?:hemat|diskon|disc)\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%/gi, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s|:;·–—-]+|[\s|:;·–—-]+$/g, "")
    .trim();
}

export function customerName(product: ProductWithTiers) {
  return (
    customerText(product.product_name, product) ||
    customerText(product.brand, product) ||
    "Produk"
  );
}
