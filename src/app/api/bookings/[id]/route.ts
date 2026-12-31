import { route } from "@/lib/http";
import { loadBooking } from "@/server/booking/view";
export const GET = route({ access: "user" }, async ({ user, params }) => ({ booking: await loadBooking(params.id, user.id) }));
