import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";
import { route } from "@/lib/http";
import { selectTrip } from "@/server/booking/service";
import { listBookings } from "@/server/booking/view";
export const GET = route({ access: "guest" }, async ({ user }) => ({ bookings: await listBookings(user.id) }));
export const POST = route({ access: "guest", body: z.object({ tripId: z.string().max(200), language: z.enum(LANGUAGE_CODES).default("en") }), limit: 30 }, ({ user, body }) =>
  selectTrip({ userId: user.id, conversationId: null, tripId: body.tripId, language: body.language }));
