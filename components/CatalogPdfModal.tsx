"use client";
import { useMemo, useState } from "react";
import {
  pdfFilename,
  renderCatalog,
  type CatalogLayout,
  type CatalogPdfItem,
} from "../lib/pdf";
import { customerText } from "../lib/customer-text";
import { photo } from "./shared";
import SalesDialog from "./SalesDialog";
import { SalesProfileFields, useQuote } from "./QuoteState";
import PdfActions from "./PdfActions";

export default function CatalogPdfModal({
  list,
  title,
  close,
}: {
  list: CatalogPdfItem[];
  title: string;
  close: () => void;
}) {
  const { profile } = useQuote();
  const [layout, setLayout] = useState<CatalogLayout>("photos");
  const [noPrices, setNoPrices] = useState(false);
  const [tiers, setTiers] = useState(false);
  const [onlyWithPhoto, setOnlyWithPhoto] = useState(false);
  const [heading, setHeading] = useState(title);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    key: string;
    file: File;
    list: CatalogPdfItem[];
  } | null>(null);
  const withPhoto = useMemo(
    () => list.filter(({ p }) => Boolean(p.image_path?.trim())),
    [list],
  );
  const exportList = onlyWithPhoto ? withPhoto : list;
  const max = layout === "photos" ? 40 : 200;
  const settings = JSON.stringify([
    layout,
    noPrices,
    tiers,
    onlyWithPhoto,
    heading,
    profile,
  ]);
  const file =
    result?.key === settings && result.list === list ? result.file : null;

  async function generate() {
    if (status || !exportList.length) return;
    setResult(null);
    setError("");
    setStatus("Menyiapkan PDF…");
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
      const items = exportList.slice(0, max);
      const publicTitle =
        items.reduce((value, { p }) => customerText(value, p), heading) ||
        "Katalog";
      await renderCatalog(doc, {
        title: publicTitle,
        items,
        profile,
        layout,
        noPrices,
        includeTiers: tiers,
        imageUrl: photo,
        progress: setStatus,
      });
      setResult({
        key: settings,
        list,
        file: new File(
          [doc.output("blob")],
          pdfFilename("Katalog", publicTitle),
          {
            type: "application/pdf",
          },
        ),
      });
    } catch {
      setError(
        "PDF belum dapat dibuat. Sambungkan ke internet jika modul PDF belum tersimpan, lalu coba lagi.",
      );
    } finally {
      setStatus("");
    }
  }

  return (
    <SalesDialog title="Export Katalog PDF" close={close}>
      <fieldset className="pdf-settings" disabled={!!status}>
        <label>
          Layout
          <select
            value={layout}
            onChange={(e) => setLayout(e.target.value as CatalogLayout)}
          >
            <option value="photos">Brosur Foto (Grid 2 Kolom)</option>
            <option value="table">Pricelist Ringkas (Tabel)</option>
          </select>
        </label>
        <label>
          Judul Katalog
          <input
            value={heading}
            maxLength={115}
            onChange={(e) => setHeading(e.target.value)}
          />
        </label>
        <div className="pdf-switches">
          <label className="switch">
            <input
              type="checkbox"
              checked={onlyWithPhoto}
              onChange={(e) => setOnlyWithPhoto(e.target.checked)}
            />{" "}
            Hanya yang Ada Foto ({withPhoto.length.toLocaleString("id-ID")})
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={noPrices}
              onChange={(e) => {
                setNoPrices(e.target.checked);
                if (e.target.checked) setTiers(false);
              }}
            />{" "}
            Tanpa Harga
          </label>
          <label className="switch">
            <input
              type="checkbox"
              checked={tiers}
              disabled={noPrices}
              onChange={(e) => setTiers(e.target.checked)}
            />{" "}
            Tampilkan Harga Tier Qty
          </label>
        </div>
        <SalesProfileFields />
      </fieldset>
      {!exportList.length ? (
        <p className="stock-warning">
          {onlyWithPhoto
            ? "Belum ada produk berfoto di filter katalog ini."
            : "Belum ada produk untuk diekspor."}
        </p>
      ) : exportList.length > max ? (
        <p className="stock-warning">
          Filter memuat {exportList.length.toLocaleString("id-ID")} produk.
          Cetak {max} produk pertama
          {layout === "photos"
            ? ", pilih layout tabel, atau persempit filter per brand."
            : " atau persempit filter per brand."}
        </p>
      ) : (
        <p>
          {exportList.length.toLocaleString("id-ID")} produk siap diekspor.
        </p>
      )}
      {status && (
        <p role="status" aria-live="polite">
          {status}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {file ? (
        <PdfActions file={file} />
      ) : (
        <button
          className="primary"
          type="button"
          disabled={!!status || !exportList.length}
          onClick={() => void generate()}
        >
          {exportList.length > max
            ? `Buat PDF · ${max} produk pertama`
            : "Buat PDF"}
        </button>
      )}
    </SalesDialog>
  );
}
