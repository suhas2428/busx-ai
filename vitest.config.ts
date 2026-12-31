import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    env: {
      TZ: "America/New_York", // Proves dates do not depend on the server's timezone.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://busx:busx@localhost:5432/busx_test",
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      DEMO_MODE: "true", RAZORPAY_WEBHOOK_SECRET: "whsec_test", APP_URL: "http://localhost:3000",
    },
    fileParallelism: false,
  },
});
