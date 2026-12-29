import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "nodemailer", "@pdf-lib/fontkit"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**", "./assets/**"] },
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default config;
