/* Public sales shell only. Auth, API, RSC and mutation requests pass through. */
const PREFIX = "csa-sales-";
const SHELL = PREFIX + "shell-v6.1";
const IMAGES = PREFIX + "photos-v1";
const routes = ["/", "/promo", "/kalkulator", "/stok"];
const requiredArtwork = [
  "/pwa-icon/192",
  "/pwa-icon/512",
  "/manifest.webmanifest",
];
const logos = ["/csa-logo.png", "/csa-logo.svg"];
const artwork = [...requiredArtwork, ...logos];
const staticPath = "/_next/static/";
const bucket = "/storage/v1/object/public/product-images/";

function isHtml(response) {
  return (
    response.ok &&
    !response.redirected &&
    (response.headers.get("content-type") || "").includes("text/html")
  );
}

async function warmShell() {
  const cache = await caches.open(SHELL);
  const assets = new Set(requiredArtwork);
  // A phone may install from any sales tab and immediately lose its signal.
  // Preload each page's own scripts and stylesheet before activating the worker.
  const pages = await Promise.all(
    routes.map(async (path) => {
      const response = await fetch(path, {
        credentials: "omit",
        cache: "reload",
      });
      if (!isHtml(response)) throw new Error("Sales page unavailable");
      const html = await response.clone().text();
      for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const url = new URL(
          match[1].replaceAll("&amp;", "&"),
          self.location.origin,
        );
        if (
          url.origin === self.location.origin &&
          url.pathname.startsWith(staticPath)
        )
          assets.add(url.href);
      }
      return [path, response];
    }),
  );
  await cache.addAll(
    [...assets].map(
      (url) => new Request(url, { credentials: "omit", cache: "reload" }),
    ),
  );
  // The header and PNG icon generator both have a fallback if the logos are absent.
  await Promise.all(logos.map((url) => cache.add(url).catch(() => {})));
  await Promise.all(pages.map(([path, response]) => cache.put(path, response)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(warmShell().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== SHELL && name !== IMAGES)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function navigation(request, path) {
  try {
    const response = await fetch(request);
    if (isHtml(response)) {
      try {
        await (await caches.open(SHELL)).put(path, response.clone());
      } catch {
        /* Storage full. */
      }
    } else if (response.status >= 500) {
      return (
        (await caches.match(path, { cacheName: SHELL, ignoreVary: true })) ||
        response
      );
    }
    return response;
  } catch {
    return (
      (await caches.match(path, { cacheName: SHELL, ignoreVary: true })) ||
      Response.error()
    );
  }
}

let imageWrites = Promise.resolve();
function storeImage(cache, request, response) {
  // Serialize eviction so concurrent downloads cannot leave an oversized cache.
  imageWrites = imageWrites
    .catch(() => {})
    .then(async () => {
      await cache.put(request, response);
      const keys = await cache.keys();
      for (const old of keys.slice(0, Math.max(0, keys.length - 150)))
        await cache.delete(old);
    });
  return imageWrites;
}

async function asset(request, image) {
  const cache = await caches.open(image ? IMAGES : SHELL).catch(() => null);
  const hit = cache && (await cache.match(request, { ignoreVary: !image }));
  if (hit && !(request.mode === "cors" && hit.type === "opaque")) return hit;
  // Supabase public images support CORS. Readable responses avoid the large
  // per-object quota padding browsers assign to opaque cross-origin images.
  const crossOriginPhoto =
    image &&
    request.mode === "no-cors" &&
    new URL(request.url).origin !== self.location.origin;
  const response = crossOriginPhoto
    ? await fetch(
        new Request(request, { mode: "cors", credentials: "omit" }),
      ).catch(() => fetch(request))
    : await fetch(request);
  if (
    cache &&
    !response.redirected &&
    (response.ok || (image && response.type === "opaque"))
  ) {
    try {
      if (image) await storeImage(cache, request, response.clone());
      else await cache.put(request, response.clone());
    } catch {
      /* The network response is still usable when storage is full. */
    }
  }
  return response;
}

self.addEventListener("message", (event) => {
  if (
    event.data?.type !== "sales-photos" ||
    !Array.isArray(event.data.urls) ||
    !event.source ||
    !routes.includes(new URL(event.source.url).pathname)
  )
    return;
  event.waitUntil(
    (async () => {
      for (const candidate of event.data.urls.slice(-150)) {
        try {
          const url = new URL(candidate);
          if (
            !["http:", "https:"].includes(url.protocol) ||
            !url.pathname.startsWith(bucket)
          )
            continue;
          await asset(
            new Request(url, { mode: "no-cors", credentials: "omit" }),
            true,
          );
        } catch {
          /* An unavailable photo must not prevent saving the next one. */
        }
      }
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    request.headers.has("authorization") ||
    request.headers.has("range") ||
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch")
  )
    return;
  const url = new URL(request.url);
  if (url.searchParams.has("_rsc")) return;
  if (
    url.pathname.startsWith(bucket) &&
    (request.destination === "image" ||
      (request.mode === "cors" && request.credentials === "omit"))
  ) {
    event.respondWith(asset(request, true));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && routes.includes(url.pathname)) {
    event.respondWith(navigation(request, url.pathname));
  } else if (
    url.pathname.startsWith(staticPath) ||
    artwork.includes(url.pathname)
  ) {
    event.respondWith(asset(request, false));
  }
});
