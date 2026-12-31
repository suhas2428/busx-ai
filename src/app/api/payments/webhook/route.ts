import { route } from "@/lib/http";
import { handleWebhook } from "@/server/payments/webhook";
export const maxDuration = 60;
export const POST = route({ access: "public", skipOriginCheck: true, limit: 600 }, async ({ req }) =>
  handleWebhook(await req.text(), req.headers.get("x-razorpay-signature") ?? "", req.headers.get("x-razorpay-event-id")));
