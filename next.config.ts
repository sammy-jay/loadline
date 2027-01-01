import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["mongodb", "mongodb-memory-server-core", "exceljs", "nodemailer", "@pdf-lib/fontkit"],
  outputFileTracingIncludes: { "/**": ["./assets/**"] },
  devIndicators: false,
  // Other sites cannot show the app inside their own page, and browsers keep to https once they have used it.
  headers: async () => [{ source: "/:path*", headers: [
    { key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ] }],
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default config;
