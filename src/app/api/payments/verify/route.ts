import { z } from "zod";
import { route } from "@/lib/http";
import { verifyPayment } from "@/server/booking/service";
import { loadBooking } from "@/server/booking/view";
export const maxDuration = 60;
const body = z.object({ bookingId: z.string(), orderId: z.string().max(100), paymentId: z.string().max(100), signature: z.string().max(200) });
export const POST = route({ access: "user", body, limit: 20 }, async ({ user, body }) => {
  await verifyPayment({ ...body, userId: user.id });
  return { status: (await loadBooking(body.bookingId, user.id)).status };
});
