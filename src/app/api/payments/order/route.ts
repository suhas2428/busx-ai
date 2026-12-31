import { z } from "zod";
import { env } from "@/lib/env";
import { route } from "@/lib/http";
import { createPaymentOrder } from "@/server/booking/service";
/** `approved` is the passenger pressing Pay on the amount shown. Without it no order is made. */
const body = z.object({ bookingId: z.string(), approved: z.literal(true, "Confirm the payment first.") });
export const POST = route({ access: "user", body, limit: 15 }, async ({ user, body }) => {
  const o = await createPaymentOrder(body.bookingId, user.id);
  // The key id is public by design. The secret never leaves the server.
  return { ...o, keyId: o.isDemo ? null : env().RAZORPAY_KEY_ID };
});
