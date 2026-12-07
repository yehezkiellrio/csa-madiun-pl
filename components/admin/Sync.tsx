"use client";
import { useState } from "react";
import { adminClient, snapshot, reason } from "../../lib/admin/data";
import type { Preview } from "../../lib/admin/workbook";
import { Drop, type PanelProps } from "./ui";
export default function Sync({ data, run }: PanelProps) {
  const [preview, set] = useState<Preview | null>(null),
    [name, fileName] = useState(""),
    [step, progress] = useState("");
  async function pick(files: File[]) {
    await run(async () => {
      set(null);
      const f = files[0];
      if (files.length !== 1 || !f?.name.toLowerCase().endsWith(".xlsx"))
        throw Error("Pilih satu file .xlsx");
      const [X, tools, current] = await Promise.all([
        import("xlsx"),
        import("../../lib/admin/workbook"),
        snapshot(),
      ]);
      set(
        tools.inspect(
          X.read(await f.arrayBuffer(), { type: "array", cellNF: true }),
          current,
        ),
      );
      fileName(f.name);
      return "Preview selesai.";
    }, false);
  }
  async function commit() {
    if (!preview || preview.errors.length) return;
    await run(async () => {
      const db = adminClient(),
        { order } = await import("../../lib/admin/workbook");
      const log = await db
        .from("sync_logs")
        .insert({ source_filename: name })
        .select("id")
        .single()
        .throwOnError();
      const job = log.data!.id;
      let part = 0;
      try {
        for (const dest of order) {
          const rows = preview.changes[dest];
          for (let i = 0; i < rows.length; i += 100) {
            progress(
              dest + " · " + (i + 1) + "–" + Math.min(i + 100, rows.length),
            );
            await db
              .rpc("stage_catalog_batch", {
                job,
                part,
                dest,
                changes: rows.slice(i, i + 100),
              })
              .throwOnError();
            part++;
          }
        }
        progress("Menerapkan perubahan");
        const result = await db
          .rpc("finish_catalog_sync", { job, expected: part })
          .throwOnError();
        if (result.data !== "OK") throw Error(result.data ?? "Commit gagal");
        set(null);
        return "Sync berhasil.";
      } catch (e) {
        await db
          .from("sync_logs")
          .update({
            status: "failed",
            finished_at: new Date().toISOString(),
            error_message: reason(e),
          })
          .eq("id", job)
          .eq("status", "running");
        throw e;
      } finally {
        progress("");
      }
    });
  }
  const changed = preview
    ? Object.values(preview.changes).reduce((n, a) => n + a.length, 0)
    : 0;
  return (
    <>
      <section className="panel">
        <h2>Master Excel</h2>
        <p>
          Unduh template berisi data aktif. Baris yang tidak disertakan tetap
          tersimpan.
        </p>
        <button
          className="secondary"
          onClick={() =>
            run(async () => {
              const [X, tools, current] = await Promise.all([
                import("xlsx"),
                import("../../lib/admin/workbook"),
                snapshot(),
              ]);
              X.writeFile(tools.exportBook(current), "CSA-Madiun-Master.xlsx");
              return "Master Excel siap diunduh.";
            }, false)
          }
        >
          Export Master Excel
        </button>
        <Drop
          accept=".xlsx"
          label="Pilih atau tarik workbook 3-sheet"
          pick={pick}
        />
        {preview && (
          <>
            <h3>Preview · {name}</h3>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    {["Sheet", "Valid", "Baru", "Berubah", "Sama"].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(preview.stats).map(([t, n]) => (
                    <tr key={t}>
                      <td>
                        {t === "promo_summaries"
                          ? "BRAND_PROMO_SUMMARY"
                          : t.toUpperCase()}
                      </td>
                      <td>{n.valid}</td>
                      <td>{n.added}</td>
                      <td>{n.edited}</td>
                      <td>{n.same}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!!preview.errors.length && (
              <details open>
                <summary>{preview.errors.length} kesalahan</summary>
                <ul>
                  {preview.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </details>
            )}
            <button
              className="primary"
              disabled={!changed || !!preview.errors.length}
              onClick={commit}
            >
              Commit ke Database · {changed} baris
            </button>
          </>
        )}
        <p role="status">{step}</p>
      </section>
      <section className="panel">
        <h2>Riwayat sync</h2>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {["Waktu WIB", "Workbook", "Status", "Baris", "Keterangan"].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td>
                    {new Date(l.started_at).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                    })}
                  </td>
                  <td>{l.source_filename}</td>
                  <td>{l.status}</td>
                  <td>{l.rows_processed}</td>
                  <td>
                    {l.error_message || "—"}
                    {l.status === "running" && (
                      <button
                        className="secondary"
                        onClick={() =>
                          run(async () => {
                            if (!confirm("Batalkan sync yang belum selesai?"))
                              return "";
                            await adminClient()
                              .from("sync_logs")
                              .update({
                                status: "failed",
                                finished_at: new Date().toISOString(),
                                error_message: "Dibatalkan admin",
                              })
                              .eq("id", l.id)
                              .eq("status", "running")
                              .throwOnError();
                            return "Riwayat diperbarui.";
                          })
                        }
                      >
                        Batalkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.logs.length && <p>Belum ada riwayat.</p>}
      </section>
      <button
        className="secondary"
        onClick={() =>
          run(async () => {
            if (
              !confirm(
                "Hapus seluruh produk, tier terkait, dan promo berkode DEMO-?",
              )
            )
              return "";
            await adminClient().rpc("remove_catalog_demo").throwOnError();
            set(null);
            return "Data demo dihapus.";
          })
        }
      >
        Hapus Data Demo
      </button>
    </>
  );
}
