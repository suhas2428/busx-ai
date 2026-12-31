import { z } from "zod";
import { databaseUrl } from "./databaseUrl";

const opt = z.string().optional().transform((v) => v?.trim() || undefined);
const Env = z.object({
  DATABASE_URL: z.string().min(1),
  DATA_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64 encoded"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  CRON_SECRET: opt,
  DEMO_MODE: z.string().optional().transform((v) => v === "true"),
  ANTHROPIC_API_KEY: opt, ANTHROPIC_MODEL: opt,
  AI_GATEWAY_API_KEY: opt,
  BHASHINI_USER_ID: opt, BHASHINI_API_KEY: opt, BHASHINI_PIPELINE_ID: opt,
  RAZORPAY_KEY_ID: opt, RAZORPAY_KEY_SECRET: opt, RAZORPAY_WEBHOOK_SECRET: opt,
  BUS_PROVIDER_URL: opt, BUS_PROVIDER_API_KEY: opt,
  WHATSAPP_PHONE_NUMBER_ID: opt, WHATSAPP_ACCESS_TOKEN: opt, WHATSAPP_TEMPLATE_NAME: opt, WHATSAPP_TEMPLATE_LANG: opt,
  MSG91_AUTH_KEY: opt, MSG91_TEMPLATE_ID: opt,
  RESEND_API_KEY: opt, EMAIL_FROM: opt,
});

let cached: z.infer<typeof Env> | null = null;
/** Read on first use, so builds do not need runtime secrets. */
export function env() {
  if (cached) return cached;
  const r = Env.safeParse({ ...process.env, DATABASE_URL: databaseUrl(process.env) });
  if (!r.success) throw new Error(`Invalid environment: ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}. See .env.example.`);
  return (cached = r.data);
}
