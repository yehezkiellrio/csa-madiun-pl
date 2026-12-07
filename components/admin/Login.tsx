"use client";
import { useState } from "react";
import { createClient } from "../../lib/supabase/client";
import { LockKeyhole } from "lucide-react";
export default function Login() {
  const [busy, set] = useState(false),
    [error, msg] = useState("");
  return (
    <section className="panel admin-login">
      <LockKeyhole />
      <h1>Login admin</h1>
      <p>Masuk untuk mengelola pricelist CSA Madiun.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = new FormData(e.currentTarget);
          set(true);
          msg("");
          try {
            const db = createClient();
            const login = await db.auth.signInWithPassword({
              email: String(form.get("email")).trim(),
              password: String(form.get("password")),
            });
            if (login.error)
              throw Error(
                login.error.code === "invalid_credentials"
                  ? "Email atau password salah."
                  : "Login gagal. " + login.error.message,
              );
            const admin = await db.rpc("is_catalog_admin");
            if (admin.error || !admin.data) {
              await db.auth.signOut({ scope: "local" });
              throw Error(
                admin.error
                  ? "Verifikasi admin gagal. Coba lagi."
                  : "Akun ini tidak terdaftar sebagai admin katalog.",
              );
            }
            location.replace("/admin");
          } catch (err) {
            msg(err instanceof Error ? err.message : "Gagal terhubung.");
            set(false);
          }
        }}
      >
        <label>
          Email
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
    </section>
  );
}
