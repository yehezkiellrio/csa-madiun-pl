"use client";
import { useState } from "react";
import Link from "./SalesLink";
import { ArrowRight, CalendarDays, Gift, PackageCheck } from "lucide-react";
import { Copy, date, divs, useClock } from "./shared";
import type { PromoSummary } from "../lib/types";
export default function Promo({
  rows,
  initial,
}: {
  rows: PromoSummary[];
  initial: number;
}) {
  const [div, set] = useState("Semua"),
    now = useClock(initial);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
  }).format(now);
  const cards = rows.filter(
    (r) =>
      (div === "Semua" || r.division === div) &&
      r.is_active &&
      (!r.valid_from || r.valid_from <= today) &&
      (!r.valid_until || r.valid_until >= today),
  );
  return (
    <>
      <div className="heading">
        <h1>Contekan Promo</h1>
        <p>Program brand dan syarat pemesanan.</p>
      </div>
      <div className="pills">
        {divs.map((d) => (
          <button key={d} aria-pressed={d === div} onClick={() => set(d)}>
            {d}
          </button>
        ))}
      </div>
      <div className="promogrid">
        {cards.map((r) => (
          <article className="panel program" key={r.id}>
            <span className="meta">
              {r.division} · {r.brand}
            </span>
            <h2>{r.program_title}</h2>
            <p>{r.promo_summary}</p>
            {r.min_order_note && (
              <p>
                <PackageCheck />
                {r.min_order_note}
              </p>
            )}
            {r.bonus_note && (
              <p>
                <Gift />
                {r.bonus_note}
              </p>
            )}
            <p>
              <CalendarDays />
              {r.valid_from ? date(r.valid_from) : "Awal terbuka"} –{" "}
              {r.valid_until ? date(r.valid_until) : "Tanpa batas akhir"}
            </p>
            <Copy
              label="Copy Promo WA"
              value={[
                `*Promo ${r.brand} — ${r.program_title}*`,
                "Skema: " + r.promo_summary,
                r.min_order_note && "Min. Order: " + r.min_order_note,
                r.bonus_note && "Bonus: " + r.bonus_note,
                (r.valid_from || r.valid_until) &&
                  `Periode: ${r.valid_from ? date(r.valid_from) : "Awal terbuka"} – ${r.valid_until ? date(r.valid_until) : "Tanpa batas akhir"}`,
              ]
                .filter(Boolean)
                .join("\n")}
            />
            <Link href={"/?brand=" + encodeURIComponent(r.brand)}>
              Lihat Produk Brand Ini <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
      {!cards.length && (
        <p className="panel">Belum ada program aktif untuk divisi ini.</p>
      )}
    </>
  );
}
