"use client";
import { useState } from "react";
import { adminClient } from "../../lib/admin/data";
import type { Product, PromoSummary, Division } from "../../lib/types";
import { applyCascadingDiscount } from "../../lib/pricing";
import { rp, divs } from "../shared";
import { Modal, type PanelProps } from "./ui";
const productFields = {
  base_pricelist: "Harga dasar",
  promo_price: "Harga promo nett",
  reg_discount_formula: "Diskon reguler",
  promo_discount_formula: "Diskon promo",
  promo_min_qty: "Minimum qty",
  promo_bonus_text: "Bonus",
  promo_valid_until: "Promo berakhir",
};
const promoFields = {
  promo_code: "Kode promo",
  brand: "Brand",
  program_title: "Judul program",
  promo_summary: "Ringkasan skema",
  min_order_note: "Minimum order",
  bonus_note: "Bonus",
  valid_from: "Mulai berlaku",
  valid_until: "Berlaku sampai",
};
export default function Editor({
  data,
  run,
  promo,
}: PanelProps & { promo: boolean }) {
  const [search, set] = useState(""),
    [division, div] = useState(""),
    [brand, choose] = useState(""),
    [editing, edit] = useState<Product | PromoSummary | "new" | null>(null),
    [limit, more] = useState(40),
    [error, note] = useState("");
  const items = (promo ? data.promo_summaries : data.products).filter(
    (r) =>
      (!division || r.division === division) &&
      (!brand || r.brand === brand) &&
      ("sku_code" in r
        ? [r.sku_code, r.product_name, r.brand]
        : [r.promo_code, r.program_title, r.brand]
      )
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const current = editing && editing !== "new" ? editing : null;
  const initial = (k: string) =>
    String((current as unknown as Record<string, unknown>)?.[k] ?? "");
  const start = (r: typeof editing) => {
    note("");
    edit(r);
  };
  return (
    <section className="panel">
      <div className="results">
        <h2>{promo ? "Contekan promo" : "Edit produk"}</h2>
        {promo && (
          <button className="primary" onClick={() => start("new")}>
            Tambah promo
          </button>
        )}
      </div>
      <div className="fields">
        <label>
          Cari
          <input
            value={search}
            onChange={(e) => set(e.target.value)}
            placeholder="Nama atau kode"
          />
        </label>
        <label>
          Divisi
          <select
            value={division}
            onChange={(e) => {
              div(e.target.value);
              choose("");
            }}
          >
            <option value="">Semua</option>
            {divs.slice(1).map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Brand
          <select value={brand} onChange={(e) => choose(e.target.value)}>
            <option value="">Semua</option>
            {[
              ...new Set(
                (promo ? data.promo_summaries : data.products)
                  .filter((r) => !division || r.division === division)
                  .map((r) => r.brand),
              ),
            ]
              .sort()
              .map((b) => (
                <option key={b}>{b}</option>
              ))}
          </select>
        </label>
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {["Kode", "Produk / program", "Brand", "Status", "Aksi"].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {items.slice(0, limit).map((r) => (
              <tr key={"sku_code" in r ? r.sku_code : r.id}>
                <td>{"sku_code" in r ? r.sku_code : r.promo_code}</td>
                <td>
                  {"sku_code" in r ? (
                    <>
                      {r.product_name}
                      <br />
                      {rp(r.base_pricelist)} / {r.unit}
                    </>
                  ) : (
                    r.program_title
                  )}
                </td>
                <td>{r.brand}</td>
                <td>{r.is_active ? "Aktif" : "Nonaktif"}</td>
                <td>
                  <button className="secondary" onClick={() => start(r)}>
                    Edit
                  </button>
                  {promo && "id" in r && r.is_active && (
                    <button
                      onClick={() =>
                        run(async () => {
                          if (!confirm("Nonaktifkan " + r.program_title + "?"))
                            return "";
                          await adminClient()
                            .from("promo_summaries")
                            .update({ is_active: false })
                            .eq("id", r.id)
                            .select("id")
                            .single()
                            .throwOnError();
                          return "Promo dinonaktifkan.";
                        })
                      }
                    >
                      Nonaktifkan
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length === 0 && <p>Data tidak ditemukan.</p>}
      {items.length > limit && (
        <button onClick={() => more(limit + 40)}>Tampilkan lebih banyak</button>
      )}
      {editing && (
        <Modal
          title={
            editing === "new"
              ? "Tambah promo"
              : promo
                ? "Edit promo"
                : "Edit " + initial("sku_code")
          }
          close={() => edit(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget),
                s = (k: string) => String(fd.get(k) ?? "").trim(),
                opt = (k: string) => s(k) || null;
              void run(async () => {
                try {
                  const db = adminClient(),
                    is_active = fd.get("is_active") === "on";
                  if (promo) {
                    const fields = {
                      promo_code: s("promo_code"),
                      division: s("division") as Division,
                      brand: s("brand"),
                      program_title: s("program_title"),
                      promo_summary: s("promo_summary"),
                      valid_from: opt("valid_from"),
                      valid_until: opt("valid_until"),
                      bonus_note: opt("bonus_note"),
                      min_order_note: opt("min_order_note"),
                      is_active,
                    };
                    if (
                      fields.valid_from &&
                      fields.valid_until &&
                      fields.valid_from > fields.valid_until
                    )
                      throw Error("Tanggal akhir mendahului tanggal mulai.");
                    const q =
                      editing === "new"
                        ? db.from("promo_summaries").insert(fields)
                        : db
                            .from("promo_summaries")
                            .update(fields)
                            .eq("id", initial("id"));
                    await q.select("id").single().throwOnError();
                  } else {
                    const regular = opt("reg_discount_formula"),
                      formula = opt("promo_discount_formula");
                    applyCascadingDiscount(100, regular);
                    applyCascadingDiscount(100, formula);
                    await db
                      .from("products")
                      .update({
                        base_pricelist: Number(s("base_pricelist")),
                        promo_price:
                          opt("promo_price") === null
                            ? null
                            : Number(s("promo_price")),
                        reg_discount_formula: regular,
                        promo_discount_formula: formula,
                        promo_min_qty: opt("promo_min_qty"),
                        promo_bonus_text: opt("promo_bonus_text"),
                        promo_valid_until: opt("promo_valid_until"),
                        is_active,
                      })
                      .eq("sku_code", initial("sku_code"))
                      .select("sku_code")
                      .single()
                      .throwOnError();
                  }
                  edit(null);
                  return "Perubahan tersimpan.";
                } catch (err) {
                  note(
                    typeof err === "object" && err && "message" in err
                      ? String(err.message)
                      : "Gagal menyimpan",
                  );
                  throw err;
                }
              });
            }}
          >
            {promo && (
              <label>
                Divisi
                <select
                  name="division"
                  defaultValue={initial("division") || "D1"}
                >
                  {divs.slice(1).map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
            )}
            {Object.entries(promo ? promoFields : productFields).map(
              ([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    name={k}
                    defaultValue={initial(k)}
                    type={
                      [
                        "promo_valid_until",
                        "valid_from",
                        "valid_until",
                      ].includes(k)
                        ? "date"
                        : ["base_pricelist", "promo_price"].includes(k)
                          ? "number"
                          : "text"
                    }
                    min="0"
                    step="0.01"
                    required={[
                      "base_pricelist",
                      "promo_code",
                      "brand",
                      "program_title",
                      "promo_summary",
                    ].includes(k)}
                  />
                </label>
              ),
            )}
            <label className="switch">
              <input
                name="is_active"
                type="checkbox"
                defaultChecked={current?.is_active ?? true}
              />
              Aktif
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary">Simpan</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
