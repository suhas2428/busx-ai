import { z } from "zod";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { recordPaymentFailure } from "@/server/booking/service";
export const POST = route({ access: "user", body: z.object({ orderId: z.string().max(100), reason: z.string().max(200) }), limit: 15 }, async ({ user, body }) => {
  if (!(await db.payment.findFirst({ where: { orderId: body.orderId, booking: { userId: user.id } } }))) throw notFound("This payment");
  await recordPaymentFailure(body.orderId, body.reason);
});
