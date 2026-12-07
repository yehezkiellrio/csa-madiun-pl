"use client";
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <section className="panel">
      <h1>Data belum dapat dimuat</h1>
      <p>Periksa koneksi dan konfigurasi Supabase.</p>
      <button className="primary" onClick={reset}>
        Coba lagi
      </button>
    </section>
  );
}
