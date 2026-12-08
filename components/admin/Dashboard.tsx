"use client";
import { useState, useEffect, useRef } from "react";
import {
  snapshot,
  adminClient,
  reason,
  type Snapshot,
} from "../../lib/admin/data";
import Sync from "./Sync";
import Photos from "./Photos";
import Editor from "./Editor";
import StockUpload from "./StockUpload";
export default function Dashboard() {
  const [tab, select] = useState(0),
    [data, set] = useState<Snapshot | null>(null),
    [busy, loading] = useState(true),
    [msg, notice] = useState(""),
    lock = useRef(false);
  async function run(work: () => Promise<string>, refresh = true) {
    if (lock.current) return;
    lock.current = true;
    loading(true);
    notice("");
    let message = "";
    try {
      message = await work();
    } catch (e) {
      message = reason(e);
    } finally {
      if (refresh)
        try {
          set(await snapshot());
        } catch (e) {
          message += " · Gagal memuat data: " + reason(e);
        }
      notice(message);
      lock.current = false;
      loading(false);
    }
  }
  useEffect(() => {
    void run(async () => "");
  }, []);
  const props = data ? { data, run } : null;
  return (
    <section className="admin">
      <div className="results">
        <div>
          <p className="meta">CSA Madiun</p>
          <h1>Admin katalog</h1>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const { error } = await adminClient().auth.signOut({
                scope: "local",
              });
              if (error) throw error;
              location.replace("/login");
              return "";
            }, false)
          }
        >
          Logout
        </button>
      </div>
      <div className="pills">
        {[
          "Sync Excel",
          "Foto produk",
          "Edit produk",
          "Contekan promo",
          "Update Stok",
        ].map((name, i) => (
          <button
            key={name}
            disabled={busy}
            aria-pressed={i === tab}
            onClick={() => {
              select(i);
              notice("");
              if (i === 0 && tab !== 0) void run(async () => "");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite">
        {busy ? "Memproses…" : msg}
      </p>
      {!busy && !data && tab !== 4 && (
        <button onClick={() => run(async () => "")}>Coba lagi</button>
      )}
      <fieldset disabled={busy} className="adminbody">
        {tab === 4 ? (
          <StockUpload run={run} />
        ) : (
          props &&
          (tab === 0 ? (
            <Sync {...props} />
          ) : tab === 1 ? (
            <Photos {...props} />
          ) : (
            <Editor key={tab} {...props} promo={tab === 3} />
          ))
        )}
      </fieldset>
    </section>
  );
}
