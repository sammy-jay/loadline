import type { MetadataRoute } from "next";
import { AREAS } from "@/lib/areas";
import { appUrl } from "@/lib/mail";

// Read when asked for, so the address always matches APP_URL.
export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...AREAS.map((a) => `/product/${a.slug}`), "/pricing", "/security", "/help", "/contact", "/set-up", "/privacy", "/terms"].map((p) => ({ url: `${appUrl()}${p}` }));
}
