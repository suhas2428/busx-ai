import { audit } from "@/server/admin";
import { route } from "@/lib/http";
import { reconcile } from "@/server/booking/service";
/** Asks the bus provider what happened to a paid booking, then confirms or refunds it to match. */
export const POST = route({ access: "admin" }, async ({ user, params }) => {
  await audit(user.id, "booking.reconcile", params.id);
  return { status: await reconcile(params.id) };
});
