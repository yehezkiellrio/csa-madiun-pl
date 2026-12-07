import Link from "next/link";
export default function Page() {
  return (
    <section className="panel">
      <h1>Admin CSA Madiun</h1>
      <p>Login admin akan tersedia pada Phase 3.</p>
      <Link className="primary" href="/">
        Kembali ke katalog
      </Link>
    </section>
  );
}
