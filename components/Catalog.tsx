"use client";
import {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  Search,
  List,
  LayoutGrid,
  SlidersHorizontal,
  ChevronRight,
  ShoppingCart,
  FileDown,
} from "lucide-react";
import type { ProductWithTiers } from "../lib/types";
import { getEffectiveProductPricing } from "../lib/pricing";
import { Photo, rp, num, date, divs, useClock } from "./shared";
import Detail from "./Detail";
import { useQuote } from "./QuoteState";
import CatalogPdfModal from "./CatalogPdfModal";

type Priced = {
  p: ProductWithTiers;
  q: ReturnType<typeof getEffectiveProductPricing>;
  terms: string[];
};
const ProductCards = memo(function ProductCards({
  list,
  grid,
  limit,
  select,
}: {
  list: Priced[];
  grid: boolean;
  limit: number;
  select: (p: ProductWithTiers) => void;
}) {
  return (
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
  );
});

function updateUrl(values: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== window.location.href)
    window.history.replaceState(null, "", url);
}

const options = (items: string[]) =>
  [...new Set(items)].sort().map((item) => <option key={item}>{item}</option>);
const statuses = options(["PL Resmi", "Promo Aktif", "Ref. Trx"]);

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
  const [draft, setDraft] = useState(search);
  const deferred = useDeferredValue(draft.trim().toLowerCase());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastWritten = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const selectedSku = get("sku");
  const select = useMemo(
    () => (p: ProductWithTiers) => updateUrl({ sku: p.sku_code }),
    [],
  );
  const selected = useMemo(
    () =>
      selectedSku ? rows.find((p) => p.sku_code === selectedSku) : undefined,
    [rows, selectedSku],
  );
  const [pdfOpen, setPdfOpen] = useState(false);
  const { open: openQuote } = useQuote();
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    if (lastWritten.current !== search) {
      clearTimeout(timer.current);
      setDraft(search);
    }
    lastWritten.current = null;
  }, [search]);
  useEffect(() => {
    const restore = () => {
      clearTimeout(timer.current);
      setDraft(new URL(location.href).searchParams.get("q") || "");
      setLimit(40);
    };
    window.addEventListener("popstate", restore);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  function typeSearch(value: string) {
    setDraft(value);
    setLimit(40);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (window.location.pathname !== "/") return;
      lastWritten.current = value;
      updateUrl({ q: value });
    }, 300);
  }
  function update(values: Record<string, string>) {
    if ("q" in values) {
      clearTimeout(timer.current);
      setDraft(values.q);
    }
    updateUrl(values);
    setLimit(40);
  }
  const priced = useMemo(
    () =>
      rows.map((p) => ({
        p,
        q: getEffectiveProductPricing(p, now),
        terms: [
          p.sku_code,
          p.sku_alias,
          p.brand,
          p.product_name,
          p.category,
        ].map((value) => value?.toLowerCase() || ""),
      })),
    [rows, now],
  );
  const counts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of rows)
      totals.set(row.division, (totals.get(row.division) || 0) + 1);
    return totals;
  }, [rows]);
  const byDiv = useMemo(
    () => (div ? priced.filter(({ p }) => p.division === div) : priced),
    [priced, div],
  );
  const brands = useMemo(() => options(byDiv.map(({ p }) => p.brand)), [byDiv]);
  const byBrand = useMemo(
    () => (brand ? byDiv.filter(({ p }) => p.brand === brand) : byDiv),
    [byDiv, brand],
  );
  const categories = useMemo(
    () => options(byBrand.map(({ p }) => p.category)),
    [byBrand],
  );
  const keywords = useMemo(
    () => deferred.split(/\s+/).filter(Boolean),
    [deferred],
  );
  const list = useMemo(
    () =>
      byBrand.filter(
        ({ p, q, terms }) =>
          (!cat || cat === p.category) &&
          keywords.every((word) => terms.some((term) => term.includes(word))) &&
          (!promo || q.promoActive) &&
          (!status ||
            (status === "Promo Aktif"
              ? q.promoActive
              : status === p.data_status)),
      ),
    [byBrand, cat, keywords, promo, status],
  );
  const active = [brand, cat, status, promo].filter(Boolean).length;
  const pdfTitle = [
    "Katalog",
    brand,
    cat,
    div,
    promo ? "Promo" : status,
    draft.trim(),
  ]
    .filter(Boolean)
    .join(" ");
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
              value={draft}
              onChange={(e) => typeSearch(e.target.value)}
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
              {d} <small>{i ? counts.get(d) || 0 : rows.length}</small>
            </button>
          ))}
        </div>
        <button
          className="filter-toggle"
          aria-expanded={open}
          aria-controls="advanced-filters"
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={16} /> Filter{" "}
          {active > 0 && <span>{active}</span>}
        </button>
        <div
          id="advanced-filters"
          className={"fields advanced-filters" + (open ? " expanded" : "")}
        >
          <label>
            Brand
            <select
              value={brand}
              onChange={(e) => update({ brand: e.target.value, category: "" })}
            >
              <option value="">Semua brand</option>
              {brands}
            </select>
          </label>
          <label>
            Kategori
            <select
              value={cat}
              onChange={(e) => update({ category: e.target.value })}
            >
              <option value="">Semua kategori</option>
              {categories}
            </select>
          </label>
          <label>
            Status data
            <select
              value={status}
              onChange={(e) => update({ status: e.target.value })}
            >
              <option value="">Semua status</option>
              {statuses}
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
        <div className="catalog-tools">
          <button
            type="button"
            className="secondary"
            disabled={!list.length}
            onClick={() => setPdfOpen(true)}
          >
            <FileDown size={16} aria-hidden="true" /> Export PDF
          </button>
          <button
            type="button"
            className="icon"
            aria-label="Buka keranjang penawaran"
            onClick={openQuote}
          >
            <ShoppingCart size={18} />
          </button>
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
      </div>
      <ProductCards list={list} grid={grid} limit={limit} select={select} />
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
      {pdfOpen && (
        <CatalogPdfModal
          list={list}
          title={pdfTitle}
          close={() => setPdfOpen(false)}
        />
      )}
      {selected && (
        <Detail
          key={selected.sku_code}
          p={selected}
          now={now}
          close={() => updateUrl({ sku: "" })}
        />
      )}
    </>
  );
}
