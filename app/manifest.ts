import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CSA Madiun — Master Pricelist",
    short_name: "CSA Pricelist",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#0067ce",
    icons: [192, 512].map((size) => ({
      src: `/pwa-icon/${size}`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
}
