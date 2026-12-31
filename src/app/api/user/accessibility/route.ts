import { AccessibilitySchema, savedPreferences } from "@/server/account";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
export const GET = route({ access: "user" }, async ({ user }) => ({ accessibility: (await savedPreferences(user.id)).accessibility }));
export const PUT = route({ access: "guest", body: AccessibilitySchema }, async ({ user, body }) => { await db.accessibilityPreferences.upsert({ where: { userId: user.id }, create: { userId: user.id, ...body }, update: body }); });
export const DELETE = route({ access: "user" }, async ({ user }) => { await db.accessibilityPreferences.deleteMany({ where: { userId: user.id } }); });
