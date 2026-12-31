import { defineConfig } from "prisma/config";
try { process.loadEnvFile(".env"); } catch { /* environment supplied by the host */ }

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Migrations hold a session lock, so they need the direct address when the host also offers a pooled one.
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "postgresql://localhost/busx" },
});
