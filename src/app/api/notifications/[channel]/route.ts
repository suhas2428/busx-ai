import { z } from "zod";
import { notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { loadBooking } from "@/server/booking/view";
import { sendTicket } from "@/server/notifications";
const CHANNEL = { whatsapp: "WHATSAPP", sms: "SMS", email: "EMAIL" } as const;
export const POST = route({ access: "user", body: z.object({ bookingId: z.string() }), limit: 6 }, async ({ user, params, body }) => {
  const channel = CHANNEL[params.channel as keyof typeof CHANNEL];
  if (!channel) throw notFound("That delivery method");
  await loadBooking(body.bookingId, user.id);
  return sendTicket(body.bookingId, channel);
});
