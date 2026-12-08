"use client";
import { useState } from "react";
import Decimal from "decimal.js";
import type { ProductWithTiers } from "../lib/types";
import {
  applyCascadingDiscount,
  getEffectiveProductPricing,
} from "../lib/pricing";
import { Copy, num, rp, tierUnit, packSuffix, useClock, date } from "./shared";
import Link from "./SalesLink";
import { AddToQuote } from "./QuoteState";
const parse = (s: string) =>
  /^\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.replace(",", ".")) : NaN;
export default function Calculator({
  p,
  missing,
  initial,
}: {
  p?: ProductWithTiers;
  missing: boolean;
  initial: number;
}) {
  const now = useClock(initial),
    quote = p && getEffectiveProductPricing(p, now);
  const [tier, setTier] = useState(""),
    [override, setOverride] = useState<{
      base: string;
      formula: string;
    } | null>(null);
  const [qty, setQty] = useState("1"),
    [mode, setMode] = useState("base");
  const [manualUnit, setUnit] = useState("pcs"),
    [manualPack, setPack] = useState("Dus"),
    [factorText, setFactor] = useState("");
  const t = p?.price_tiers.find((t) => t.id === tier);
  const flat = quote?.promoActive && p?.promo_price != null;
  const defaultBase =
    t && p
      ? (t.tier_price ??
        (t.discount_formula ? p.base_pricelist : tierUnit(p, t)))
      : flat
        ? p?.promo_price
        : p?.base_pricelist;
  const base = override?.base ?? String(defaultBase ?? "");
  const formula =
    override?.formula ??
    (t
      ? t.tier_price !== null
        ? ""
        : t.discount_formula || ""
      : flat
        ? ""
        : ((quote?.promoActive ? p?.promo_discount_formula : null) ??
          p?.reg_discount_formula ??
          ""));
  const unit = p?.unit ?? manualUnit,
    pack = p?.conversion_unit ?? manualPack,
    factor = p ? p.conversion_factor : factorText ? parse(factorText) : null;
  const usePack = mode === "pack" && factor !== null;
  let result: {
    nett: number;
    discount: number | null;
    units: number;
    packs: number | null;
    packPrice: number | null;
    total: number;
  } | null = null;
  let error = "";
  try {
    if (
      !unit.trim() ||
      (factor !== null &&
        (!pack.trim() || !Number.isFinite(factor) || factor <= 0))
    )
      throw Error("Lengkapi satuan dan faktor konversi positif.");
    if (base) {
      const start = parse(base),
        n = parse(qty);
      if (!Number.isFinite(n) || n <= 0)
        throw Error("Masukkan kuantitas lebih dari nol.");
      if (!Number.isFinite(start))
        throw Error("Gunakan angka tanpa pemisah ribuan.");
      const nett = applyCascadingDiscount(start, formula),
        units = usePack ? new Decimal(n).mul(factor!) : new Decimal(n);
      const packPrice =
        !override && t?.tier_converted_price != null
          ? t.tier_converted_price
          : !override && !t && quote?.convertedUnitPrice != null
            ? quote.convertedUnitPrice
            : null;
      const total =
        usePack && packPrice !== null
          ? new Decimal(n).mul(packPrice)
          : units.mul(nett);
      if (total.mul(100).gt(Number.MAX_SAFE_INTEGER))
        throw Error("Total melebihi batas hitung.");
      const benchmark = !override && p ? p.base_pricelist : start;
      result = {
        nett,
        packPrice: factor
          ? (packPrice ?? new Decimal(nett).mul(factor).toNumber())
          : null,
        units: units.toNumber(),
        packs: factor ? units.div(factor).toNumber() : null,
        total: total.toDecimalPlaces(2).toNumber(),
        discount: benchmark ? +(100 * (1 - nett / benchmark)).toFixed(4) : null,
      };
    }
  } catch (e) {
    error =
      e instanceof RangeError
        ? "Periksa harga dan rumus diskon (0–100% per tahap)."
        : (e as Error).message;
  }
  const terms = override
    ? "Harga disesuaikan manual"
    : t
      ? [t.tier_label, t.min_qty_note].filter(Boolean).join(" · ")
      : [
          quote?.minQtyNote,
          quote?.bonusNote,
          quote?.promoActive &&
            p?.promo_valid_until &&
            "Berlaku s.d. " + date(p.promo_valid_until),
        ]
          .filter(Boolean)
          .join(" · ");
  const wa = result
    ? [
        p && `*${p.product_name}*`,
        t && !override && "Skema: " + t.tier_label,
        "Harga Nett: " +
          rp(result.nett) +
          " / " +
          unit +
          packSuffix(result.packPrice, pack),
        "Qty: " +
          (usePack
            ? `${num(parse(qty))} ${pack} (${num(result.units)} ${unit})`
            : `${num(result.units)} ${unit}`),
        `*Total: ${rp(result.total)}*`,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  return (
    <>
      <div className="heading">
        <h1>Kalkulator Harga</h1>
        <p>
          {p
            ? p.product_name + " · " + p.sku_code
            : missing
              ? "SKU tidak ditemukan. Masukkan harga secara manual."
              : "Hitung diskon bertingkat, kuantitas, dan nilai penawaran."}
        </p>
      </div>
      <div className="calcgrid">
        <section className="panel">
          <h2>Dasar perhitungan</h2>
          {p && <Link href="/kalkulator">Gunakan kalkulator manual</Link>}
          {!!p?.price_tiers.length && (
            <div className="pills">
              {[null, ...p.price_tiers].map((v) => (
                <button
                  key={v?.id || "default"}
                  aria-pressed={!override && tier === (v?.id || "")}
                  onClick={() => {
                    setTier(v?.id || "");
                    setOverride(null);
                  }}
                >
                  {v?.tier_label || "Harga produk"}
                </button>
              ))}
            </div>
          )}
          <label>
            Harga dasar per {unit} (Rp)
            <input
              inputMode="decimal"
              value={base}
              placeholder="100000"
              onChange={(e) => setOverride({ base: e.target.value, formula })}
            />
          </label>
          <label>
            Diskon bertingkat
            <input
              value={formula}
              placeholder="45+10+3,5"
              onChange={(e) => setOverride({ base, formula: e.target.value })}
            />
          </label>
          {!p && (
            <div className="fields">
              <label>
                Satuan dasar
                <input
                  value={manualUnit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </label>
              <label>
                Satuan kemasan
                <input
                  value={manualPack}
                  onChange={(e) => setPack(e.target.value)}
                />
              </label>
              <label>
                Isi per kemasan
                <input
                  inputMode="decimal"
                  placeholder="Opsional"
                  value={factorText}
                  onChange={(e) => setFactor(e.target.value)}
                />
              </label>
            </div>
          )}
          <div className="fields">
            <label>
              Jumlah
              <input
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            <label>
              Satuan jumlah
              <select
                value={usePack ? "pack" : "base"}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="base">{unit}</option>
                {factor !== null && <option value="pack">{pack}</option>}
              </select>
            </label>
          </div>
          {terms && <p>{terms}</p>}
          {error && <p role="alert">{error}</p>}
        </section>
        <section className="panel summary">
          <h2>Ringkasan hitungan</h2>
          <dl>
            <dt>Harga nett / {unit}</dt>
            <dd>{result ? rp(result.nett) : "—"}</dd>
            <dt>Diskon efektif</dt>
            <dd>
              {result?.discount != null ? num(result.discount) + "%" : "—"}
            </dd>
            <dt>Kuantitas</dt>
            <dd>
              {result ? num(result.units) + " " + unit : "—"}
              {result?.packs != null && " · " + num(result.packs) + " " + pack}
            </dd>
          </dl>
          <p>Subtotal</p>
          <h2 className="total">{result ? rp(result.total) : "—"}</h2>
          {result && <Copy value={wa} label="Copy Hitungan WA" />}
          {p && result && (
            <AddToQuote
              label="+ Ke Penawaran"
              item={{
                sku_code: p.sku_code,
                tier_id: t?.id ?? null,
                qty: parse(qty),
                unit_mode: usePack ? "pack" : "base",
                custom_nett: override ? result.nett : null,
              }}
            />
          )}
        </section>
      </div>
    </>
  );
}
