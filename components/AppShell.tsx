"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SalesLink, { isSalesPath } from "./SalesLink";
import { useEffect, useState } from "react";
import {
  Layers,
  Tickets,
  Calculator,
  Moon,
  Sun,
  UserRound,
  Boxes,
  Package,
} from "lucide-react";
const links = [
  { url: "/", label: "Katalog", Icon: Layers },
  { url: "/promo", label: "Promo", Icon: Tickets },
  { url: "/kalkulator", label: "Kalkulator", Icon: Calculator },
  { url: "/stok", label: "Stok", Icon: Package },
];
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [logo, setLogo] = useState(0);
  const sales = isSalesPath(path);
  useEffect(() => {
    if (
      !sales ||
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    const workers = navigator.serviceWorker;
    void workers.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    if (workers.controller) return;
    // Images fetched before the first worker claims this tab bypass its fetch handler.
    const earlyPhotos = new Set<string>();
    const remember = (image: HTMLImageElement) => {
      if (
        image.currentSrc &&
        new URL(image.currentSrc).pathname.startsWith(
          "/storage/v1/object/public/product-images/",
        )
      ) {
        earlyPhotos.add(image.currentSrc);
      }
    };
    const loaded = (event: Event) => {
      if (event.target instanceof HTMLImageElement) remember(event.target);
    };
    const claimed = () => {
      for (const image of document.images) remember(image);
      workers.controller?.postMessage({
        type: "sales-photos",
        urls: [...earlyPhotos].slice(-150),
      });
      document.removeEventListener("load", loaded, true);
    };
    document.addEventListener("load", loaded, true);
    workers.addEventListener("controllerchange", claimed, { once: true });
    return () => {
      document.removeEventListener("load", loaded, true);
      workers.removeEventListener("controllerchange", claimed);
    };
  }, [sales]);
  const nav = links.map(({ url, label, Icon }) => (
    <SalesLink
      key={url}
      href={url}
      aria-current={url === path ? "page" : undefined}
    >
      <Icon size={17} />
      {label}
    </SalesLink>
  ));
  function theme() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("csa-theme", dark ? "dark" : "light");
    } catch {}
  }
  return (
    <>
      <header>
        <div className="bar">
          <SalesLink href="/" className="identity">
            {logo < 2 ? (
              <img
                src={logo === 0 ? "/csa-logo.svg" : "/csa-logo.png"}
                alt=""
                onError={() => setLogo(logo + 1)}
              />
            ) : (
              <Boxes size={31} />
            )}
            <span>
              CSA Madiun<small>Master Pricelist</small>
            </span>
          </SalesLink>
          <nav className="desktop">{nav}</nav>
          <div className="actions">
            <button
              className="icon"
              aria-label="Ganti mode terang atau gelap"
              onClick={theme}
            >
              <Moon className="moon" />
              <Sun className="sun" />
            </button>
            <Link
              className="icon"
              aria-label="Admin"
              href="/login"
              prefetch={false}
            >
              <UserRound />
            </Link>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <nav className="mobile">{nav}</nav>
    </>
  );
}
