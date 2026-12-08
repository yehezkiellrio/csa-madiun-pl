"use client";
import { useEffect, useState } from "react";
import { Check, Clipboard, Image as ImageIcon } from "lucide-react";
import type { Product, PriceTier } from "../lib/types";
import { applyCascadingDiscount } from "../lib/pricing";
export const num = (n: number) =>
  n.toLocaleString("id-ID", { maximumFractionDigits: 6 });
export const rp = (n: number) =>
  "Rp" + n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
export const date = (s: string | null) =>
  s
    ? new Date(s + "T12:00:00Z").toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : "—";
export const divs = ["Semua", "D1", "D2", "D3", "Lain"];
const wibDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });
export function useClock(initial: number) {
  const [now, set] = useState(() => new Date(initial));
  useEffect(() => {
    let day = wibDay.format(initial);
    const update = () => {
      const current = new Date();
      const today = wibDay.format(current);
      if (today !== day) {
        day = today;
        set(current);
      }
    };
    update();
    const id = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [initial]);
  return now;
}
export function tierUnit(p: Product, t: PriceTier) {
  return (
    t.tier_price ??
    (t.discount_formula
      ? applyCascadingDiscount(p.base_pricelist, t.discount_formula)
      : t.tier_converted_price !== null && p.conversion_factor
        ? t.tier_converted_price / p.conversion_factor
        : null)
  );
}
export function packSuffix(price: number | null, unit: string | null) {
  return price !== null && unit ? " (" + rp(price) + " / " + unit + ")" : "";
}

export function photo(path: string | null) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return (
    (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "") +
    "/storage/v1/object/public/product-images/" +
    path
      .replace(/\?v=\d+$/, "")
      .split("/")
      .map(encodeURIComponent)
      .join("/") +
    (path.match(/\?v=\d+$/)?.[0] ?? "")
  );
}
export function Photo({ p }: { p: Product }) {
  const src = photo(p.image_path);
  const [bad, set] = useState("");
  return src && src !== bad ? (
    <img
      className="photo"
      src={src}
      alt={p.product_name}
      loading="lazy"
      onError={() => set(src)}
    />
  ) : (
    <span className="placeholder" aria-label="Foto belum tersedia">
      <ImageIcon />
    </span>
  );
}
export function Copy({ value, label }: { value: string; label: string }) {
  const [status, set] = useState("");
  useEffect(() => set(""), [value]);
  return (
    <div>
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Tersalin");
          } catch {
            set("Salin manual");
          }
        }}
      >
        {status === "Tersalin" ? <Check size={16} /> : <Clipboard size={16} />}
        {status || label}
      </button>
      {status === "Salin manual" && (
        <textarea
          readOnly
          aria-label={label}
          value={value}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
