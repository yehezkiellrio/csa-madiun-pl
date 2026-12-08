"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Loading from "../app/loading";
import { readSnapshot, refreshSnapshot, type Snapshot } from "../lib/offline";
import Catalog from "./Catalog";
import Promo from "./Promo";
import Calculator from "./Calculator";
import OfflineBar from "./OfflineBar";
import Stock from "./Stock";
import { QuoteProvider } from "./QuoteState";
import { QuoteAccess } from "./QuoteDrawer";

function Sales() {
  const path = usePathname();
  const query = useSearchParams();
  const sku = path === "/kalkulator" ? query.get("sku") : null;
  const [quoteOpen, setQuoteOpen] = useState(false);
  const openQuote = useCallback(() => setQuoteOpen(true), []);
  const [stored, setStored] = useState<{
    snapshot: Snapshot;
    persistent: boolean;
  } | null>(null);
  const [online, setOnline] = useState(true);
  const [checkedLocal, setCheckedLocal] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [initial] = useState(Date.now);
  const sequence = useRef(0);

  const refresh = useCallback(
    async (manual: boolean) => {
      const request = ++sequence.current;
      setNotice("");
      if (!navigator.onLine) {
        setOnline(false);
        setBusy(false);
        if (manual) setNotice("Hubungkan ke internet untuk memperbarui.");
        return;
      }
      setBusy(true);
      try {
        const saved = await refreshSnapshot();
        if (sequence.current !== request) return;
        setStored(saved);
        setOnline(navigator.onLine);
        if (manual && saved.persistent) {
          let pdfNotice = "";
          if (navigator.serviceWorker?.controller) {
            try {
              // An explicit offline save also fetches the same lazy chunks
              // used by the export buttons under the production worker.
              await import(/* webpackChunkName: "pdf-engine" */ "jspdf");
            } catch {
              pdfNotice = " · Modul PDF belum tersimpan";
            }
          }
          if (sequence.current !== request) return;
          const count =
            path === "/stok"
              ? (saved.snapshot.stocks?.length ?? 0)
              : saved.snapshot.products.length;
          setNotice(
            "Tersimpan · " + count.toLocaleString("id-ID") + " SKU" + pdfNotice,
          );
        }
      } catch {
        if (sequence.current !== request) return;
        setOnline(false);
        if (manual) setNotice("Update gagal. Coba lagi saat koneksi tersedia.");
      } finally {
        if (sequence.current === request) setBusy(false);
      }
    },
    [path],
  );

  useEffect(() => {
    let mounted = true;
    void readSnapshot().then((local) => {
      if (!mounted) return;
      setCheckedLocal(true);
      if (local)
        setStored((current) =>
          current && current.snapshot.savedAt >= local.snapshot.savedAt
            ? current
            : local,
        );
    });
    const reconnect = () => void refresh(false);
    const disconnect = () => {
      ++sequence.current;
      setOnline(false);
      setBusy(false);
      setNotice("");
    };
    reconnect();
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      mounted = false;
      ++sequence.current;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, [path, sku, refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const data = stored?.snapshot;
  const product =
    path === "/kalkulator" && sku
      ? data?.products.find((p) => p.sku_code === sku)
      : undefined;
  return (
    <QuoteProvider products={data?.products} initial={initial} open={openQuote}>
      <OfflineBar
        online={online}
        busy={busy}
        savedAt={data?.savedAt}
        persistent={stored?.persistent}
        notice={notice}
        update={() => void refresh(true)}
      />
      {path === "/kalkulator" && (!sku || data || (!busy && checkedLocal)) ? (
        <Calculator
          key={sku || "manual"}
          p={product}
          missing={!!sku && !product}
          initial={initial}
        />
      ) : path === "/stok" ? (
        <Stock
          products={data?.products}
          rows={data?.stocks}
          meta={data?.stockMeta}
          busy={busy || !checkedLocal}
        />
      ) : data ? (
        path === "/promo" ? (
          <Promo rows={data.summaries} initial={initial} />
        ) : (
          <Catalog rows={data.products} initial={initial} />
        )
      ) : busy || !checkedLocal ? (
        <Loading />
      ) : (
        <section className="panel" role="status">
          <h2>Belum ada katalog offline</h2>
          <p>
            Hubungkan perangkat ke internet, lalu pilih Simpan / Update Offline
            untuk mengunduh katalog pertama.
          </p>
        </section>
      )}
      <QuoteAccess open={quoteOpen} close={() => setQuoteOpen(false)} />
    </QuoteProvider>
  );
}

export default function SalesWorkspace() {
  return (
    <Suspense fallback={<Loading />}>
      <Sales />
    </Suspense>
  );
}
