import { PreferencesSchema, savedPreferences } from "@/server/account";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
export const GET = route({ access: "user" }, async ({ user }) => ({ preferences: (await savedPreferences(user.id)).preferences }));
export const PUT = route({ access: "guest", body: PreferencesSchema }, async ({ user, body }) => { await db.userPreferences.upsert({ where: { userId: user.id }, create: { userId: user.id, ...body }, update: body }); });
export const DELETE = route({ access: "user" }, async ({ user }) => { await db.userPreferences.deleteMany({ where: { userId: user.id } }); });
