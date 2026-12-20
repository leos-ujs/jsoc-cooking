import type { MetadataRoute } from "next";

// Tells phones how to install the site as an app: its name, icon and colours,
// and that it should open full screen without the browser bars.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JSoc Cooking",
    short_name: "JSoc Cooking",
    description: "Plan JSoc Friday night dinners and Shabbat lunches",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f9fafb",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
