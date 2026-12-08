"use client";
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Camera, Search } from "lucide-react";
import {
  stockNameOrder,
  stockNumber,
  stockStamp,
  type StockItem,
  type StockSummary,
} from "../lib/stock";

import type { ProductWithTiers } from "../lib/types";
import { buildStockMatcher, stockSearch } from "../lib/stock-match";
import SalesLink from "./SalesLink";

const pageSize = 50;
const staleAfter = 72 * 60 * 60 * 1000;
type Sort = "name" | "high" | "low";
const byName = (a: StockItem, b: StockItem) =>
  stockNameOrder.compare(a.stock_name, b.stock_name) ||
  stockNameOrder.compare(a.stock_code, b.stock_code);
const sorting: Record<Sort, (a: StockItem, b: StockItem) => number> = {
  name: byName,
  high: (a, b) => b.onhand - a.onhand || byName(a, b),
  low: (a, b) => a.onhand - b.onhand || byName(a, b),
};

function useStale(timestamp?: string) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (!timestamp) {
      setStale(false);
      return;
    }
    const deadline = Date.parse(timestamp) + staleAfter;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      const remaining = deadline - Date.now();
      setStale(remaining < 0);
      if (remaining >= 0)
        timer = setTimeout(check, Math.min(remaining + 1, staleAfter));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [timestamp]);
  return stale;
}

const StockCards = memo(function StockCards({
  rows,
  limit,
  match,
}: {
  rows: StockItem[];
  limit: number;
  match: ReturnType<typeof buildStockMatcher>;
}) {
  return (
    <ul className="stock-cards">
      {rows.slice(0, limit).map((row) => {
        const matched = match(row);
        const href = matched
          ? "/?sku=" + encodeURIComponent(matched.sku_code)
          : "/?q=" + encodeURIComponent(stockSearch(row));
        return (
          <li className="stock-card" key={row.stock_code}>
            <div className="stock-item">
              <span className="meta">{row.brand_name}</span>
              <h3>{row.stock_name}</h3>
              <span className="meta">
                {row.stock_code} · {row.pack_name}
              </span>
              <SalesLink
                className={"stock-link" + (matched ? " match" : "")}
                href={href}
              >
                {matched?.image_path && (
                  <Camera size={14} aria-label="Ada foto" />
                )}
                {matched ? "Lihat di Katalog" : "Cari di Katalog"}
              </SalesLink>
            </div>
            <div
              className={"stock-quantity" + (row.onhand <= 5 ? " thin" : "")}
            >
              <strong>{stockNumber.format(row.onhand)}</strong>
              <small>{row.pack_name}</small>
            </div>
          </li>
        );
      })}
    </ul>
  );
});

export default function Stock({
  products,
  rows,
  meta,
  busy,
}: {
  products?: ProductWithTiers[];
  rows?: StockItem[];
  meta?: StockSummary | null;
  busy: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [order, setOrder] = useState<Sort>("name");
  const [limit, setLimit] = useState(pageSize);
  const search = useDeferredValue(query);
  const match = useMemo(() => buildStockMatcher(products), [products]);
  const stale = useStale(meta?.updated_at);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(draft.trim().toLowerCase());
      setLimit(pageSize);
    }, 300);
    return () => clearTimeout(timer);
  }, [draft]);
  const { index, brands, ready } = useMemo(() => {
    const counts = new Map<string, number>();
    let ready = 0;
    const index = (rows ?? []).map((row) => {
      counts.set(row.brand_name, (counts.get(row.brand_name) ?? 0) + 1);
      if (row.onhand > 0) ready++;
      return {
        row,
        terms: [row.stock_code, row.stock_name, row.brand_name].map((value) =>
          value.toLowerCase(),
        ),
      };
    });
    return {
      index,
      brands: [...counts].sort(([a], [b]) => stockNameOrder.compare(a, b)),
      ready,
    };
  }, [rows]);
  const activeBrand = brands.some(([name]) => name === brand) ? brand : "";
  const filtered = useMemo(
    () =>
      index
        .filter(
          ({ row, terms }) =>
            (!activeBrand || row.brand_name === activeBrand) &&
            (!search || terms.some((term) => term.includes(search))),
        )
        .map(({ row }) => row)
        .sort(sorting[order]),
    [index, activeBrand, order, search],
  );

  return (
    <section className="stock">
      <div className="stock-heading">
        <h1>Stok Gudang</h1>
        <p>
          {meta
            ? "Update stok: " + stockStamp(meta.updated_at)
            : "Belum ada update stok"}
        </p>
        {rows && (
          <p>
            {stockNumber.format(ready)} SKU ready ·{" "}
            {stockNumber.format(rows.length)} total SKU ·{" "}
            {stockNumber.format(brands.length)} brand
          </p>
        )}
        {stale && (
          <p className="stock-warning">
            Data stok lebih dari 3 hari — konfirmasi ulang ke admin/gudang
          </p>
        )}
      </div>
      {!rows?.length ? (
        <p className="panel" role="status">
          {!rows && busy
            ? "Memuat stok gudang…"
            : !rows
              ? "Stok belum tersedia di perangkat ini. Sambungkan ke internet, lalu pilih Simpan / Update Offline."
              : "Belum ada stok gudang yang diunggah."}
        </p>
      ) : (
        <>
          <div className="panel stock-controls">
            <div className="search">
              <Search size={19} aria-hidden="true" />
              <input
                aria-label="Cari stok"
                type="search"
                placeholder="Cari kode, barang, atau brand"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <div className="fields">
              <label>
                Brand
                <select
                  aria-label="Brand"
                  value={activeBrand}
                  onChange={(event) => {
                    setBrand(event.target.value);
                    setLimit(pageSize);
                  }}
                >
                  <option value="">Semua brand</option>
                  {brands.map(([name, count]) => (
                    <option key={name} value={name}>
                      {name} ({stockNumber.format(count)} SKU)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Urutkan
                <select
                  aria-label="Urutkan"
                  value={order}
                  onChange={(event) => {
                    setOrder(event.target.value as Sort);
                    setLimit(pageSize);
                  }}
                >
                  <option value="name">Nama A–Z</option>
                  <option value="high">Stok Terbanyak</option>
                  <option value="low">Stok Terdikit</option>
                </select>
              </label>
            </div>
          </div>
          <p className="stock-results" role="status">
            {stockNumber.format(filtered.length)} barang
          </p>
          {filtered.length ? (
            <StockCards rows={filtered} limit={limit} match={match} />
          ) : (
            <p className="panel">Barang tidak ditemukan.</p>
          )}
          {filtered.length > limit && (
            <button
              className="secondary more"
              onClick={() => setLimit((value) => value + pageSize)}
            >
              Tampilkan lebih banyak
            </button>
          )}
        </>
      )}
    </section>
  );
}
