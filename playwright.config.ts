import { defineConfig, devices } from "@playwright/test";

const PORT = 3100, DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://busx:busx@localhost:5432/busx_e2e";
/** Runs against a production build and its own database: `npm run build` first. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, timezoneId: "Asia/Kolkata", locale: "en-IN", trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /(booking|keyboard|a11y|admin|api)\.spec/ },
  ],
  webServer: {
    command: `npx prisma migrate deploy && npm run db:seed && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`, timeout: 60_000,
    env: { DATABASE_URL, APP_URL: `http://localhost:${PORT}`, DEMO_MODE: "true", DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"), CRON_SECRET: "e2e-cron", ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: "e2e-admin-password" },
  },
});
