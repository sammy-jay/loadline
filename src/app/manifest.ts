import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Loadline", short_name: "Loadline", description: "Rentals, stock, AGO and backload for oil fields, in one place.",
    start_url: "/overview", display: "standalone", background_color: "#e8f1f8", theme_color: "#e8f1f8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
