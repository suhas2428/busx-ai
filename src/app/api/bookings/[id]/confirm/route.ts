import { route } from "@/lib/http";
import { reconcile } from "@/server/booking/service";
import { loadBooking } from "@/server/booking/view";
/** Asks the operator again about a paid booking. It cannot confirm one by itself. */
export const POST = route({ access: "user", limit: 10 }, async ({ user, params }) => {
  await loadBooking(params.id, user.id);
  return { status: await reconcile(params.id) };
});
