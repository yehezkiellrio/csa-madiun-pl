"use client";
import { useState, useMemo } from "react";
import { matchPhotos } from "../../lib/admin/photos";
import { adminClient, reason } from "../../lib/admin/data";
import type { Product } from "../../lib/types";
import { Photo } from "../shared";
import { Drop, type PanelProps } from "./ui";
function objectKey(sku: string) {
  if (
    sku.split("/").some((s) => !s || s === "." || s === "..") ||
    /[?#\\]/.test(sku)
  )
    throw Error("SKU tidak dapat digunakan sebagai path Storage");
  return "skus/" + sku + ".webp";
}
async function upload(file: File, p: Product) {
  const { default: compress } = await import("browser-image-compression");
  const webp = await compress(file, {
    fileType: "image/webp",
    maxSizeMB: 0.15,
    maxWidthOrHeight: 1200,
    useWebWorker: false,
    initialQuality: 0.85,
  });
  const bytes = new Uint8Array(await webp.slice(0, 12).arrayBuffer());
  if (
    String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP" ||
    webp.size > 0.15 * 1024 * 1024
  )
    throw Error("Konversi WebP 0,15 MB gagal. Pilih gambar lain.");
  const db = adminClient(),
    key = objectKey(p.sku_code),
    bucket = db.storage.from("product-images");
  const stored = await bucket.upload(key, webp, {
    upsert: true,
    contentType: "image/webp",
    cacheControl: "0",
  });
  if (stored.error) throw stored.error;
  await db
    .from("products")
    .update({ image_path: key + "?v=" + Date.now() })
    .eq("sku_code", p.sku_code)
    .select("sku_code")
    .single()
    .throwOnError();
}
async function remove(p: Product) {
  const db = adminClient(),
    path = p.image_path;
  if (!path) return;
  await db
    .from("products")
    .update({ image_path: null })
    .eq("sku_code", p.sku_code)
    .eq("image_path", path)
    .select("sku_code")
    .single()
    .throwOnError();
  if (path.split("?")[0] === "skus/" + p.sku_code + ".webp") {
    const { error } = await db.storage
      .from("product-images")
      .remove([path.split("?")[0]]);
    if (error)
      throw Error(
        "Tautan dilepas, tetapi objek Storage gagal dihapus: " + error.message,
      );
  }
}
export default function Photos({ data, run }: PanelProps) {
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState("Semua"),
    [files, setFiles] = useState<File[]>([]),
    [reports, report] = useState<Record<number, string>>({}),
    [limit, more] = useState(40);
  const matches = useMemo(
    () =>
      matchPhotos(
        files.map((f) => f.name),
        data.products,
      ),
    [files, data.products],
  );
  const list = data.products.filter(
    (p) =>
      [p.sku_code, p.product_name, p.sku_alias]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "Semua" || !!p.image_path === (filter === "Sudah Ada Foto")),
  );
  return (
    <>
      <section className="panel">
        <h2>Upload foto massal</h2>
        <Drop
          multiple
          accept="image/*"
          label="Tarik foto atau pilih dari galeri · nama file sesuai SKU atau alias"
          pick={(f) => {
            setFiles(f);
            report({});
          }}
        />
        {!!matches.length && (
          <>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Pencocokan</th>
                    <th>Produk</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((m, i) => (
                    <tr key={i}>
                      <td>{m.name}</td>
                      <td>{reports[i] || m.status}</td>
                      <td>{m.product?.product_name || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="primary"
              disabled={
                !matches.some((m, i) => m.product && reports[i] !== "Terunggah")
              }
              onClick={() =>
                run(async () => {
                  let ok = 0,
                    failed = 0;
                  for (const [i, m] of matches.entries()) {
                    if (!m.product || reports[i] === "Terunggah") continue;
                    try {
                      await upload(files[i], m.product);
                      report((r) => ({ ...r, [i]: "Terunggah" }));
                      ok++;
                    } catch (e) {
                      report((r) => ({ ...r, [i]: reason(e) }));
                      failed++;
                    }
                  }
                  return ok + " foto terunggah · " + failed + " gagal";
                })
              }
            >
              Kompres &amp; Upload Semua yang Cocok
            </button>
          </>
        )}
      </section>
      <section className="panel">
        <h2>Foto per produk</h2>
        <div className="fields">
          <label>
            Cari produk
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="SKU, alias, atau nama"
            />
          </label>
          <label>
            Status foto
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {["Semua", "Belum Ada Foto", "Sudah Ada Foto"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        {list.slice(0, limit).map((p) => (
          <div className="photo-row" key={p.sku_code}>
            <div className="mini">
              <Photo p={p} />
            </div>
            <div>
              <strong>{p.product_name}</strong>
              <p className="meta">{p.sku_code}</p>
            </div>
            <label className="secondary pick-photo">
              Upload / Ganti Foto
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f)
                    void run(async () => {
                      await upload(f, p);
                      return "Foto tersimpan.";
                    });
                }}
              />
            </label>
            {p.image_path && (
              <button
                className="secondary"
                onClick={() =>
                  run(async () => {
                    if (!confirm("Hapus foto " + p.sku_code + "?")) return "";
                    await remove(p);
                    return "Foto dihapus.";
                  })
                }
              >
                Hapus Foto
              </button>
            )}
          </div>
        ))}
        {!list.length && <p>Produk tidak ditemukan.</p>}
        {limit < list.length && (
          <button onClick={() => more(limit + 40)}>
            Tampilkan lebih banyak
          </button>
        )}
      </section>
    </>
  );
}
