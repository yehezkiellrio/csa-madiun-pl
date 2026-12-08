"use client";
import { useState } from "react";
import { ShoppingCart, Trash2 } from "lucide-react";
import {
  hasPack,
  parseQuoteQuantity,
  pricedLine,
  quoteCount,
  quoteMoney,
  recapQuote,
} from "../lib/quote";
import { pdfFilename, renderOffer } from "../lib/pdf";
import { SalesProfileFields, useQuote } from "./QuoteState";
import { Copy, Photo } from "./shared";
import SalesDialog from "./SalesDialog";
import PdfActions from "./PdfActions";

const issueText = {
  product: "Produk belum tersedia di katalog terbaru.",
  tier: "Tier ini sudah tidak tersedia. Pilih harga produk atau tier lain.",
  pack: "Satuan kemasan berubah. Pilih satuan dasar.",
  price: "Harga belum dapat dihitung. Periksa tier atau hapus item.",
};

function QuoteDrawer({ close }: { close: () => void }) {
  const { lines, total, edit, remove, clear, profile } = useQuote();
  const [shop, setShop] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ key: string; file: File } | null>(
    null,
  );
  const priced = lines.filter(pricedLine);
  const canExport =
    lines.length > 0 &&
    priced.length === lines.length &&
    !lines.some(
      ({ item }) =>
        quantities[item.id] !== undefined &&
        parseQuoteQuantity(quantities[item.id]) === null,
    );
  const recap = canExport ? recapQuote(priced, total) : "";
  const settings = JSON.stringify([
    recap,
    shop,
    profile,
    priced.map((line) => line.product.packaging_info),
  ]);
  const file = canExport && result?.key === settings ? result.file : null;

  async function generate() {
    if (!canExport || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const { jsPDF } = await import(
        /* webpackChunkName: "pdf-engine" */ "jspdf"
      );
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      await renderOffer(doc, { shop, profile, lines: priced, total });
      setResult({
        key: settings,
        file: new File([doc.output("blob")], pdfFilename("Penawaran", shop), {
          type: "application/pdf",
        }),
      });
    } catch {
      setError(
        "PDF belum dapat dibuat. Sambungkan ke internet jika modul PDF belum tersimpan, lalu coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SalesDialog
      title="Keranjang Penawaran"
      close={close}
      className="quote-drawer"
    >
      {!lines.length ? (
        <p>
          Keranjang masih kosong. Tambahkan produk dari Katalog atau Kalkulator.
        </p>
      ) : (
        <>
          <fieldset className="quote-editor" disabled={busy}>
            <ul className="quote-items">
              {lines.map(
                ({
                  item,
                  product,
                  issue,
                  nett,
                  unit,
                  alternateQty,
                  subtotal,
                }) => {
                  const tiers =
                    product?.price_tiers.filter((t) => t.is_active) ?? [];
                  const errorQty =
                    quantities[item.id] !== undefined &&
                    parseQuoteQuantity(quantities[item.id]) === null;
                  const missingTier =
                    item.tier_id && !tiers.some((t) => t.id === item.tier_id);
                  return (
                    <li className="quote-item" key={item.id}>
                      <div className="quote-item-heading">
                        {product?.image_path && (
                          <span className="quote-thumb">
                            <Photo p={product} />
                          </span>
                        )}
                        <h3>{product?.product_name ?? item.sku_code}</h3>
                        <button
                          className="icon"
                          type="button"
                          aria-label={
                            "Hapus " + (product?.product_name ?? item.sku_code)
                          }
                          onClick={() => remove(item.id)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                      {product && (
                        <div className="quote-fields quote-line-fields">
                          {(tiers.length > 0 || missingTier) && (
                            <label>
                              Tier
                              <select
                                aria-label="Tier"
                                value={item.tier_id ?? ""}
                                onChange={(e) =>
                                  edit(item.id, {
                                    tier_id: e.target.value || null,
                                    custom_nett: null,
                                  })
                                }
                              >
                                {missingTier && (
                                  <option value={item.tier_id!} disabled>
                                    Tier tidak tersedia
                                  </option>
                                )}
                                <option value="">Harga produk</option>
                                {tiers.map((t) => (
                                  <option value={t.id} key={t.id}>
                                    {t.tier_label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <label>
                            Qty
                            <input
                              inputMode="decimal"
                              aria-invalid={errorQty}
                              value={quantities[item.id] ?? String(item.qty)}
                              onChange={(e) => {
                                const text = e.target.value;
                                setQuantities((current) => ({
                                  ...current,
                                  [item.id]: text,
                                }));
                                const qty = parseQuoteQuantity(text);
                                if (qty !== null) edit(item.id, { qty });
                              }}
                            />
                          </label>
                          <label>
                            Satuan
                            <select
                              aria-label="Satuan"
                              value={item.unit_mode}
                              onChange={(e) =>
                                edit(item.id, {
                                  unit_mode:
                                    e.target.value === "pack" ? "pack" : "base",
                                })
                              }
                            >
                              <option value="base">{product.unit}</option>
                              {hasPack(product) ? (
                                <option value="pack">
                                  {product.conversion_unit}
                                </option>
                              ) : (
                                item.unit_mode === "pack" && (
                                  <option value="pack" disabled>
                                    Kemasan tidak tersedia
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                        </div>
                      )}
                      {errorQty && (
                        <p role="alert">
                          Masukkan kuantitas lebih dari nol, tanpa pemisah
                          ribuan.
                        </p>
                      )}
                      {issue && (
                        <p className="stock-warning" role="status">
                          {issueText[issue]}
                        </p>
                      )}
                      {subtotal !== undefined && nett && (
                        <div className="quote-prices">
                          <span>
                            {quoteMoney(nett)} / {unit}
                            {item.custom_nett != null && " · Nett manual"}
                            {alternateQty && (
                              <small>
                                {quoteCount(item.qty)} {unit} = {alternateQty}
                              </small>
                            )}
                          </span>
                          <strong>{quoteMoney(subtotal)}</strong>
                        </div>
                      )}
                    </li>
                  );
                },
              )}
            </ul>
            <details className="quote-info">
              <summary>Info Penawaran (Opsional)</summary>
              <label>
                Nama Toko
                <input
                  maxLength={100}
                  value={shop}
                  onChange={(e) => setShop(e.target.value)}
                />
              </label>
              <SalesProfileFields />
            </details>
            <div className="quote-summary">
              <div>
                <span>{canExport ? "Grand Total" : "Total item valid"}</span>
                <strong>{quoteMoney(total)}</strong>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (window.confirm("Kosongkan keranjang penawaran?")) clear();
                }}
              >
                Kosongkan
              </button>
            </div>
          </fieldset>
          {busy && <p role="status">Menyiapkan PDF penawaran…</p>}
          {error && <p role="alert">{error}</p>}
          {canExport && !busy && (
            <div className="pdf-actions">
              <Copy label="Copy Rekap WA" value={recap} />
              {!file && (
                <button
                  className="primary"
                  type="button"
                  onClick={() => void generate()}
                >
                  Export Penawaran PDF
                </button>
              )}
            </div>
          )}
          {file && !busy && <PdfActions file={file} />}
        </>
      )}
    </SalesDialog>
  );
}

export function QuoteAccess({
  open,
  close,
}: {
  open: boolean;
  close: () => void;
}) {
  const quote = useQuote();
  return (
    <>
      {quote.count > 0 && (
        <button className="quote-float" type="button" onClick={quote.open}>
          <ShoppingCart size={18} aria-hidden="true" />
          Penawaran · {quote.count} item · {quoteMoney(quote.total)}
        </button>
      )}
      {open && <QuoteDrawer close={close} />}
    </>
  );
}
