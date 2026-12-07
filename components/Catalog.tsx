"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  List,
  LayoutGrid,
  SlidersHorizontal,
  ChevronRight,
} from "lucide-react";
import type { ProductWithTiers } from "../lib/types";
import { getEffectiveProductPricing } from "../lib/pricing";
import { Photo, rp, num, date, divs, useClock } from "./shared";
import Detail from "./Detail";

export default function Catalog({
  rows,
  initial,
}: {
  rows: ProductWithTiers[];
  initial: number;
}) {
  const query = useSearchParams(),
    now = useClock(initial);
  const get = (key: string) => query.get(key) || "";
  const div = get("division"),
    brand = get("brand"),
    cat = get("category"),
    status = get("status"),
    search = get("q");
  const promo = get("promo") === "1",
    grid = get("view") === "grid";
  const [selected, select] = useState<ProductWithTiers | null>(null);
  const [limit, setLimit] = useState(40);
  function update(values: Record<string, string>) {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(values)) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    window.history.replaceState(null, "", url);
    setLimit(40);
  }
  const byDiv = rows.filter((p) => !div || p.division === div);
  const byBrand = byDiv.filter((p) => !brand || p.brand === brand);
  const options = (items: string[]) =>
    [...new Set(items)].sort().map((x) => <option key={x}>{x}</option>);
  const list = byBrand
    .filter((p) => !cat || cat === p.category)
    .filter((p) =>
      [p.sku_code, p.sku_alias, p.brand, p.product_name, p.category].some((s) =>
        s?.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    )
    .map((p) => ({ p, q: getEffectiveProductPricing(p, now) }))
    .filter(
      ({ p, q }) =>
        (!promo || q.promoActive) &&
        (!status ||
          (status === "Promo Aktif"
            ? q.promoActive
            : status === p.data_status)),
    );
  return (
    <>
      <section className="hero">
        <div>
          <h1>Katalog Produk</h1>
          <p>Pricelist dan promo material bangunan CSA Madiun.</p>
          <div className="search">
            <Search size={20} />
            <input
              aria-label="Cari produk"
              placeholder="Cari produk, SKU, brand, atau kategori"
              value={search}
              onChange={(e) => update({ q: e.target.value })}
            />
          </div>
        </div>
        <div className="tiles" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </section>
      <section className="panel filters">
        <div className="section-title">
          <SlidersHorizontal size={16} />
          <strong>Filter katalog</strong>
        </div>
        <div className="pills">
          {divs.map((d, i) => (
            <button
              key={d}
              aria-pressed={div === (i ? d : "")}
              onClick={() =>
                update({ division: i ? d : "", brand: "", category: "" })
              }
            >
              {d}{" "}
              <small>
                {i ? rows.filter((p) => p.division === d).length : rows.length}
              </small>
            </button>
          ))}
        </div>
        <div className="fields">
          <label>
            Brand
            <select
              value={brand}
              onChange={(e) => update({ brand: e.target.value, category: "" })}
            >
              <option value="">Semua brand</option>
              {options(byDiv.map((p) => p.brand))}
            </select>
          </label>
          <label>
            Kategori
            <select
              value={cat}
              onChange={(e) => update({ category: e.target.value })}
            >
              <option value="">Semua kategori</option>
              {options(byBrand.map((p) => p.category))}
            </select>
          </label>
          <label>
            Status data
            <select
              value={status}
              onChange={(e) => update({ status: e.target.value })}
            >
              <option value="">Semua status</option>
              {options(["PL Resmi", "Promo Aktif", "Ref. Trx"])}
            </select>
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={promo}
              onChange={(e) => update({ promo: e.target.checked ? "1" : "" })}
            />
            Hanya Promo
          </label>
        </div>
      </section>
      <div className="results">
        <h2>
          Produk <small>{list.length}</small>
        </h2>
        <div className="segments">
          {(
            [
              [false, List, "List ringkas"],
              [true, LayoutGrid, "Grid foto"],
            ] as const
          ).map(([v, I, title]) => {
            const Icon = I;
            return (
              <button
                key={String(title)}
                aria-label={String(title)}
                aria-pressed={v === grid}
                onClick={() => update({ view: v ? "grid" : "" })}
              >
                <Icon size={17} />
              </button>
            );
          })}
        </div>
      </div>
      <div className={grid ? "cards grid" : "cards"}>
        {list.slice(0, limit).map(({ p, q }) => (
          <button className="card" key={p.sku_code} onClick={() => select(p)}>
            <span className="thumb">
              <Photo p={p} />
            </span>
            <span className="body">
              <span className="meta">
                {p.division} · {p.brand}
              </span>
              <strong>{p.product_name}</strong>
              <span className="meta">
                {p.sku_code}
                {p.sku_alias && " · " + p.sku_alias}
              </span>
              {p.packaging_info && (
                <span className="meta">{p.packaging_info}</span>
              )}
              <span className="tags">
                <span
                  className={
                    "tag " +
                    (p.data_status === "Ref. Trx"
                      ? "amber"
                      : q.promoActive
                        ? "rose"
                        : "")
                  }
                >
                  {p.data_status === "Ref. Trx"
                    ? "Ref. Trx · " + date(p.last_trx_date)
                    : q.promoActive
                      ? "Promo Aktif"
                      : p.data_status === "Promo Aktif"
                        ? "Promo berakhir"
                        : "PL Resmi"}
                </span>
                {p.price_tiers.length > 0 && (
                  <span className="tag muted">
                    {p.price_tiers.length} Tier Qty
                  </span>
                )}
                {q.minQtyNote && (
                  <span className="tag muted">{q.minQtyNote}</span>
                )}
                {q.bonusNote && <span className="tag rose">{q.bonusNote}</span>}
              </span>
            </span>
            <span className="price">
              {q.promoActive && (
                <span>
                  <del>{rp(p.base_pricelist)}</del>{" "}
                  {q.effectiveDiscountPercent !== null &&
                    q.effectiveDiscountPercent > 0 && (
                      <small>Hemat {num(q.effectiveDiscountPercent)}%</small>
                    )}
                </span>
              )}
              <b>
                {rp(q.effectiveNett)} <small>/ {p.unit}</small>
              </b>
              {q.convertedUnitPrice !== null && (
                <span>
                  {rp(q.convertedUnitPrice)} / {q.convertedUnit}
                </span>
              )}
            </span>
            <ChevronRight size={16} className="chevron" />
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="panel">
          <h3>Produk tidak ditemukan</h3>
          <button
            className="secondary"
            onClick={() =>
              update({
                division: "",
                brand: "",
                category: "",
                status: "",
                q: "",
                promo: "",
              })
            }
          >
            Hapus filter
          </button>
        </div>
      )}
      {list.length > limit && (
        <button className="secondary more" onClick={() => setLimit(limit + 40)}>
          Tampilkan lebih banyak
        </button>
      )}
      {selected && <Detail p={selected} now={now} close={() => select(null)} />}
    </>
  );
}
