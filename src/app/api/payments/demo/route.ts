import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { paymentGateway, signDemoPayment } from "@/server/payments";
/** Plays the part of the gateway's hosted page in demo mode only. No money moves. */
export const POST = route({ access: "user", body: z.object({ orderId: z.string().max(100) }), limit: 15 }, async ({ user, body }) => {
  if (!paymentGateway().isDemo) throw new AppError("NOT_DEMO", "Demo payments are off on this server.", 403);
  const p = await db.payment.findFirst({ where: { orderId: body.orderId, gateway: "demo", booking: { userId: user.id } } });
  if (!p) throw notFound("This payment");
  return signDemoPayment(p.orderId);
});
