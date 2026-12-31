import { route } from "@/lib/http";
import { loadBooking } from "@/server/booking/view";
export const GET = route({ access: "user" }, async ({ user, params }) => {
  const b = await loadBooking(params.id, user.id);
  return { status: b.status, failureReason: b.failureReason };
});
