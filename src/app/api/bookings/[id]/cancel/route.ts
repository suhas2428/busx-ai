import { z } from "zod";
import { route } from "@/lib/http";
import { cancelBooking, quoteCancellation } from "@/server/booking/service";
import { loadBooking } from "@/server/booking/view";
export const GET = route({ access: "user" }, ({ user, params }) => quoteCancellation(params.id, user.id));
/** The refund the passenger agreed to is sent back, so they are never charged more than they saw. */
export const POST = route({ access: "user", body: z.object({ refundPaise: z.number().int().min(0), reason: z.string().max(200).optional() }), limit: 10 }, async ({ user, params, body }) => {
  await cancelBooking(params.id, user.id, body.refundPaise, body.reason);
  return { booking: await loadBooking(params.id, user.id) };
});
