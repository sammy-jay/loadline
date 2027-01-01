import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/mail";

// Read when asked for, so the address always matches APP_URL.
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/join/", "/reset/", "/hire/", "/quote/", "/confirm/", "/second-step", "/overview", "/calendar", "/rentals", "/inventory", "/ago", "/backload", "/service-charges", "/bills", "/savings", "/budgets", "/requests", "/equipment", "/tickets", "/quotes", "/contractors", "/files", "/reports", "/activity", "/team", "/settings", "/billing", "/import", "/sync", "/no-access"] }, sitemap: `${appUrl()}/sitemap.xml` };
}
