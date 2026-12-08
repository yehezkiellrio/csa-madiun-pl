"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { reason } from "../../lib/admin/data";
import type { StockPreview } from "../../lib/admin/stock-workbook";
import {
  stockMetaColumns,
  stockNumber,
  stockStamp,
  type StockDB,
  type StockSummary,
} from "../../lib/stock";
import { Drop, type PanelProps } from "./ui";

async function readMeta() {
  const { data, error } = await createClient<StockDB>()
    .from("stock_meta")
    .select(stockMetaColumns)
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function formattedTotal(total: string) {
  const [units, cents] = total.split(".");
  const integer = BigInt(units).toLocaleString("id-ID");
  return cents === "00" ? integer : integer + "," + cents.replace(/0$/, "");
}

export default function StockUpload({ run }: Pick<PanelProps, "run">) {
  const [meta, setMeta] = useState<StockSummary | null>(null);
  const [metaStatus, setMetaStatus] = useState("Memuat status stok…");
  const [preview, setPreview] = useState<{
    filename: string;
    data: StockPreview;
  } | null>(null);

  const metaRequest = useRef(0);
  const loadMeta = useCallback(async () => {
    const request = ++metaRequest.current;
    try {
      const data = await readMeta();
      if (request !== metaRequest.current) return;
      setMeta(data);
      setMetaStatus("");
    } catch (error) {
      if (request === metaRequest.current) {
        setMetaStatus("Gagal memuat status stok. " + reason(error));
      }
    }
  }, []);
  useEffect(() => {
    void loadMeta();
    return () => {
      ++metaRequest.current;
    };
  }, [loadMeta]);

  function pick(files: File[]) {
    void run(async () => {
      setPreview(null);
      const file = files[0];
      if (files.length !== 1 || !/\.xlsx?$/i.test(file.name)) {
        throw new Error("Pilih satu file ONHAND berformat .xls atau .xlsx.");
      }
      const { inspectStock } = await import("../../lib/admin/stock-workbook");
      setPreview({
        filename: file.name,
        data: inspectStock(await file.arrayBuffer()),
      });
      return "Preview stok siap diperiksa.";
    }, false);
  }

  function commit() {
    if (!preview?.data.rows.length || preview.data.errors.length) return;
    void run(async () => {
      const { error } = await createClient<StockDB>().rpc(
        "replace_stock_onhand",
        {
          p_filename: preview.filename,
          p_rows: preview.data.rows,
        },
      );
      if (error) throw new Error("Gagal mengganti stok. " + reason(error));
      setPreview(null);
      const message =
        "Stok gudang diperbarui · " +
        stockNumber.format(preview.data.rows.length) +
        " SKU.";
      await loadMeta();
      return message;
    }, false);
  }

  const data = preview?.data;
  return (
    <section className="panel stock-upload">
      <h2>Update Stok Gudang</h2>
      {metaStatus ? (
        <p>{metaStatus}</p>
      ) : meta ? (
        <dl className="stock-import-stats">
          <div>
            <dt>Update stok</dt>
            <dd>{stockStamp(meta.updated_at)}</dd>
          </div>
          <div>
            <dt>File sumber</dt>
            <dd>{meta.source_filename || "—"}</dd>
          </div>
          <div>
            <dt>SKU tersimpan</dt>
            <dd>{stockNumber.format(meta.row_count)}</dd>
          </div>
        </dl>
      ) : (
        <p>Belum ada file ONHAND yang diimpor.</p>
      )}
      <Drop
        accept=".xls,.xlsx"
        label="Pilih atau tarik file ONHAND (.xls / .xlsx)"
        pick={pick}
      />
      {preview && data && (
        <div className="stock-preview">
          <h3>Preview · {preview.filename}</h3>
          <dl className="stock-import-stats">
            <div>
              <dt>SKU valid</dt>
              <dd>{stockNumber.format(data.rows.length)}</dd>
            </div>
            <div>
              <dt>Total unit onhand</dt>
              <dd>{formattedTotal(data.total)}</dd>
            </div>
            <div>
              <dt>Brand</dt>
              <dd>{stockNumber.format(data.brands.length)}</dd>
            </div>
          </dl>
          {!!data.brands.length && (
            <details>
              <summary>Jumlah SKU per brand</summary>
              <ul>
                {data.brands.map(([brand, count]) => (
                  <li key={brand}>
                    {brand} · {stockNumber.format(count)} SKU
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!!data.errors.length && (
            <details open>
              <summary>
                {stockNumber.format(data.errors.length)} baris perlu diperbaiki
              </summary>
              <ul>
                {data.errors.map(({ row, message }) => (
                  <li key={row}>
                    Baris {row} · {message}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="stock-warning">
            Full Replace akan mengganti seluruh data stok lama. SKU yang absen
            dari file akan terhapus dari Stok Gudang.
          </p>
          <button
            type="button"
            className="primary"
            disabled={!data.rows.length || !!data.errors.length}
            onClick={commit}
          >
            Simpan &amp; Ganti Stok Gudang
          </button>
        </div>
      )}
    </section>
  );
}
