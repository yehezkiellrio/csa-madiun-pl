"use client";
import type { ComponentProps } from "react";

const salesPaths = new Set(["/", "/promo", "/kalkulator", "/stok"]);
export function isSalesPath(path: string) {
  return salesPaths.has(path);
}

// The sales entry points render the same sales workspace. Switching tabs
// locally also keeps the in-memory snapshot usable when IndexedDB is blocked.
export default function SalesLink({
  href,
  children,
  ...props
}: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        props.onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey ||
          (props.target && props.target !== "_self")
        )
          return;
        if (!isSalesPath(location.pathname)) return;
        const next = new URL(href, location.href);
        if (next.origin !== location.origin || !isSalesPath(next.pathname))
          return;
        event.preventDefault();
        if (next.href !== location.href)
          window.history.pushState(null, "", next);
        window.scrollTo(0, 0);
      }}
    >
      {children}
    </a>
  );
}
