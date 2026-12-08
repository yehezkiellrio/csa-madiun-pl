import type { Metadata, Viewport } from "next";
import AppShell from "../components/AppShell";
import "./globals.css";
export const metadata: Metadata = {
  title: "CSA Madiun · Master Pricelist",
  icons: { icon: "/csa-logo.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0067ce",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/pwa-icon/192" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.csaInstallPrompt=e});try{document.documentElement.classList.toggle('dark',localStorage.getItem('csa-theme')==='dark')}catch{}",
          }}
        />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
