import { route } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { loadBooking } from "@/server/booking/view";
import { ticketPdf } from "@/server/ticket";
export const GET = route({ access: "user", limit: 20 }, async ({ user, params }) => {
  const b = await loadBooking(params.id, user.id);
  if (b.status !== "CONFIRMED") throw new AppError("NOT_CONFIRMED", "A ticket is available once the booking is confirmed.", 409);
  return new Response(new Uint8Array(await ticketPdf(b)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="BUSX-${b.reference}.pdf"`, "cache-control": "private, no-store" } });
});
