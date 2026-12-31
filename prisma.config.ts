import { defineConfig } from "prisma/config";
import { migrationUrl } from "./src/lib/databaseUrl";
try { process.loadEnvFile(".env"); } catch { /* environment supplied by the host */ }

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: migrationUrl(process.env) ?? "postgresql://localhost/busx" },
});
