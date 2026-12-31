import { defineConfig } from "prisma/config";
try { process.loadEnvFile(".env"); } catch { /* environment supplied by the host */ }

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://localhost/busx" },
});
