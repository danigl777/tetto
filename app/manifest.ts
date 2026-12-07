import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "tetto.",
    short_name: "tetto.",
    description: "Administração de imóveis alugados",
    start_url: "/painel",
    display: "standalone",
    background_color: "#f2f2f2",
    theme_color: "#f2f2f2",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
