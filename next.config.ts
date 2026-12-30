import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["mongodb", "mongodb-memory-server-core", "exceljs", "nodemailer", "@pdf-lib/fontkit"],
  outputFileTracingIncludes: { "/**": ["./assets/**"] },
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default config;
