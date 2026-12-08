"use client";
import { useRef, useEffect, useState } from "react";
import Link from "./SalesLink";
import { X, Expand, Calculator } from "lucide-react";
import type { ProductWithTiers } from "../lib/types";
import { getEffectiveProductPricing } from "../lib/pricing";
import { Photo, rp, date, tierUnit, packSuffix, Copy } from "./shared";
import { AddToQuote } from "./QuoteState";

export default function Detail({
  p,
  now,
  close,
}: {
  p: ProductWithTiers;
  now: Date;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    [zoom, setZoom] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
      dialog.close();
    };
  }, []);
  const q = getEffectiveProductPricing(p, now);
  const tiers = p.price_tiers
    .filter((t) => t.is_active)
    .map((t) => {
      const unit = tierUnit(p, t);
      const pack =
        t.tier_converted_price ??
        (unit !== null && p.conversion_factor
          ? unit * p.conversion_factor
          : null);
      return { t, unit, pack };
    });
  const lines = [
    `*${p.product_name}*`,
    "Brand: " + p.brand,
    (q.promoActive ? "Harga Promo: " : "Harga: ") +
      `*${rp(q.effectiveNett)} / ${p.unit}*` +
      packSuffix(q.convertedUnitPrice, q.convertedUnit),
    p.packaging_info && "Kemasan: " + p.packaging_info,
    q.minQtyNote && "Min. Order: " + q.minQtyNote,
    q.bonusNote && "Bonus: " + q.bonusNote,
    q.promoActive &&
      p.promo_valid_until &&
      "Berlaku s.d. " + date(p.promo_valid_until),
  ].filter(Boolean);
  if (tiers.length) {
    lines.push("", "*Pilihan Harga Pengambilan:*");
    for (const { t, unit, pack } of tiers) {
      lines.push(
        `• ${t.tier_label}: ${unit === null ? "—" : rp(unit) + " / " + p.unit}` +
          packSuffix(pack, p.conversion_unit),
      );
    }
  }
  const offer = lines.join("\n");
  function dismiss() {
    if (zoom) setZoom(false);
    else close();
  }
  return (
    <dialog
      aria-label={p.product_name}
      ref={ref}
      className={zoom ? "zoom" : "sheet"}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss();
      }}
    >
      <div className="sheetbody">
        <button
          autoFocus
          className="icon close"
          aria-label="Tutup"
          onClick={dismiss}
        >
          <X />
        </button>
        {zoom ? (
          <Photo p={p} />
        ) : (
          <>
            <div className="largephoto">
              <Photo p={p} />
              {p.image_path && (
                <button
                  className="icon expand"
                  aria-label="Perbesar foto"
                  onClick={() => setZoom(true)}
                >
                  <Expand />
                </button>
              )}
              {p.image_path && (
                <button
                  className="photoarea"
                  aria-label="Lihat foto layar penuh"
                  onClick={() => setZoom(true)}
                />
              )}
            </div>
            <p className="meta">
              {p.division} · {p.brand} · {p.category}
            </p>
            <h2>{p.product_name}</h2>
            <p>
              {p.sku_code} {p.sku_alias} · {p.packaging_info || p.unit}
            </p>
            <h3>
              {rp(q.effectiveNett)} / {p.unit}
            </h3>
            {q.convertedUnitPrice !== null && (
              <p>
                {rp(q.convertedUnitPrice)} / {q.convertedUnit}
              </p>
            )}
            {q.promoActive && (
              <p>
                {[
                  q.minQtyNote,
                  q.bonusNote,
                  p.promo_valid_until
                    ? "Berlaku s.d. " + date(p.promo_valid_until)
                    : "Tanpa tanggal akhir",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {tiers.length > 0 && (
              <div className="tablewrap">
                <table>
                  <caption>Harga bertingkat</caption>
                  <thead>
                    <tr>
                      {[
                        "Tier",
                        "Syarat qty",
                        "Diskon",
                        "Harga/" + p.unit,
                        "Harga/" + (p.conversion_unit || "kemasan"),
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tiers.map(({ t, unit: u, pack }) => {
                      return (
                        <tr key={t.id}>
                          <td>{t.tier_label}</td>
                          <td>{t.min_qty_note || "—"}</td>
                          <td>{t.discount_formula || "—"}</td>
                          <td>{u === null ? "—" : rp(u)}</td>
                          <td>{pack === null ? "—" : rp(pack)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="buttons">
              <Link
                className="primary"
                href={"/kalkulator?sku=" + encodeURIComponent(p.sku_code)}
              >
                <Calculator size={17} />
                Hitung di Kalkulator
              </Link>
              <Copy label="Copy Penawaran WA" value={offer} />
              <AddToQuote
                item={{
                  sku_code: p.sku_code,
                  tier_id: null,
                  qty: 1,
                  unit_mode: "base",
                }}
                label="+ Penawaran"
              />
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
