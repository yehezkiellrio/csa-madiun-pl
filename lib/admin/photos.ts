import type { Product } from "../types";
export function matchPhotos(names: string[], products: Product[]) {
  const index = new Map<string, Set<Product>>();
  const norm = (s: string) => s.trim().toLowerCase();
  for (const p of products)
    for (const code of [p.sku_code, ...(p.sku_alias ?? "").split("/")]) {
      const k = norm(code);
      if (!k) continue;
      const set = index.get(k) ?? new Set();
      set.add(p);
      index.set(k, set);
    }
  const rows = names.map((name) => {
    const hits = index.get(norm(name.replace(/\.[^.]+$/, "")));
    return {
      name,
      product: hits?.size === 1 ? [...hits][0] : null,
      status:
        hits?.size === 1
          ? "Cocok"
          : hits?.size
            ? "Alias ambigu"
            : "Tidak Ditemukan",
    };
  });
  const counts = new Map<string, number>();
  for (const r of rows)
    if (r.product)
      counts.set(r.product.sku_code, (counts.get(r.product.sku_code) || 0) + 1);
  return rows.map((r) =>
    r.product && counts.get(r.product.sku_code)! > 1
      ? { ...r, product: null, status: "Beberapa file untuk SKU yang sama" }
      : r,
  );
}
