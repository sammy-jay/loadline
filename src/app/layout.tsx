import { APP_NAME } from "@/lib/app";
import type { Metadata, Viewport } from "next";
import { Figtree, Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import "./phone.css";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--figtree", display: "swap" });
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: APP_NAME, template: `%s, ${APP_NAME}` },
  description: "Hires, stock, AGO, backload and bills for oil and gas companies, in one place.",
};
export const viewport: Viewport = { themeColor: "#e8f1f8", width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${figtree.variable} ${inter.variable}`}><body>{children}</body></html>;
}
