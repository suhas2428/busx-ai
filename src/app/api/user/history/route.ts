import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { frequentRoutes } from "@/server/account";
export const GET = route({ access: "user" }, async ({ user }) => ({ routes: await frequentRoutes(user.id) }));
/** Deletes saved conversations. Bookings stay, because the passenger still needs them. */
export const DELETE = route({ access: "user" }, async ({ user }) => { await db.conversation.deleteMany({ where: { userId: user.id } }); });
