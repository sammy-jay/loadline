import { APP_NAME } from "@/lib/app";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME, short_name: APP_NAME, description: "Hires, stock, AGO, backload and bills for oil and gas companies, in one place.",
    start_url: "/overview", display: "standalone", background_color: "#e8f1f8", theme_color: "#e8f1f8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
