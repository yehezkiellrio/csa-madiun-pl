"use client";
import { useEffect, useRef, useState } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
declare global {
  interface Window {
    csaInstallPrompt?: InstallPrompt;
  }
}
const stamp = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default function OfflineBar({
  online,
  busy,
  savedAt,
  persistent,
  notice,
  update,
}: {
  online: boolean;
  busy: boolean;
  savedAt?: string;
  persistent?: boolean;
  notice: string;
  update: () => void;
}) {
  const [install, setInstall] = useState<"android" | "ios" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const mode = matchMedia("(display-mode: standalone)");
    const nav = navigator as Navigator & { standalone?: boolean };
    const ios =
      /iPhone|iPad|iPod/.test(nav.userAgent) ||
      (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
    const safari =
      /Safari/.test(nav.userAgent) &&
      !/CriOS|FxiOS|EdgiOS|OPiOS/.test(nav.userAgent);
    const detect = () =>
      setInstall(
        mode.matches || nav.standalone
          ? null
          : window.csaInstallPrompt
            ? "android"
            : ios && safari
              ? "ios"
              : null,
      );
    const installed = () => {
      delete window.csaInstallPrompt;
      setInstall(null);
    };
    detect();
    window.addEventListener("beforeinstallprompt", detect);
    window.addEventListener("appinstalled", installed);
    mode.addEventListener("change", detect);
    return () => {
      window.removeEventListener("beforeinstallprompt", detect);
      window.removeEventListener("appinstalled", installed);
      mode.removeEventListener("change", detect);
    };
  }, []);
  async function showInstall() {
    if (install === "ios") {
      dialog.current?.showModal();
      return;
    }
    const prompt = window.csaInstallPrompt;
    if (!prompt) return;
    delete window.csaInstallPrompt;
    setInstall(null);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      /* Prompt expired. */
    }
  }
  return (
    <aside className="offline-bar" aria-label="Status katalog">
      <span className={"connection" + (online ? "" : " offline")}>
        {online ? "Online" : "Mode Offline"}
      </span>
      <span className="update-stamp">
        {persistent === false
          ? "Tersedia selama sesi ini"
          : savedAt
            ? "Update: " + stamp.format(new Date(savedAt)) + " WIB"
            : "Belum disimpan offline"}
      </span>
      <div className="offline-actions">
        <button onClick={update} disabled={busy}>
          {busy ? "Memperbarui…" : "Simpan / Update Offline"}
        </button>
        {install && <button onClick={showInstall}>Install App</button>}
      </div>
      <span aria-live="polite" className="save-notice">
        {notice}
      </span>
      <dialog
        className="install-guide"
        ref={dialog}
        aria-labelledby="install-title"
      >
        <h2 id="install-title">Pasang di iPhone atau iPad</h2>
        <ol>
          <li>Ketuk Bagikan (Share) di Safari.</li>
          <li>
            Pilih Tambah ke Layar Utama (Add to Home Screen), lalu Tambah.
          </li>
        </ol>
        <button className="secondary" onClick={() => dialog.current?.close()}>
          Tutup
        </button>
      </dialog>
    </aside>
  );
}
