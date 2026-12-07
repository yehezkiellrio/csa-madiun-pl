"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Layers,
  Tickets,
  Calculator,
  Moon,
  Sun,
  UserRound,
  Boxes,
} from "lucide-react";
const links = [
  { url: "/", label: "Katalog", Icon: Layers },
  { url: "/promo", label: "Promo", Icon: Tickets },
  { url: "/kalkulator", label: "Kalkulator", Icon: Calculator },
];
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [logo, setLogo] = useState(0);
  const nav = links.map(({ url, label, Icon }) => (
    <Link key={url} href={url} aria-current={url === path ? "page" : undefined}>
      <Icon size={17} />
      {label}
    </Link>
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
          <Link href="/" className="identity">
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
          </Link>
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
            <Link className="icon" aria-label="Admin" href="/login">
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
