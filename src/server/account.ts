import { z } from "zod";
import { LANGUAGE_CODES, type LanguageCode } from "@/domain/languages";
import { db } from "@/lib/db";

export const PreferencesSchema = z.object({ language: z.enum(LANGUAGE_CODES), speechRate: z.number().min(0.5).max(2), voiceGender: z.enum(["male", "female"]) });
export const AccessibilitySchema = z.object({
  theme: z.enum(["dark", "light", "contrast"]), textScale: z.number().min(0.875).max(2), reducedMotion: z.boolean(), screenReader: z.boolean(), textOnly: z.boolean(), handsFree: z.boolean(),
});
export type SavedPreferences = z.infer<typeof PreferencesSchema>;
export type SavedAccessibility = z.infer<typeof AccessibilitySchema>;

export async function savedPreferences(userId: string) {
  const [p, a] = await Promise.all([db.userPreferences.findUnique({ where: { userId } }), db.accessibilityPreferences.findUnique({ where: { userId } })]);
  return {
    preferences: p && { language: p.language as LanguageCode, speechRate: p.speechRate, voiceGender: p.voiceGender as "male" | "female" },
    accessibility: a && { theme: a.theme, textScale: a.textScale, reducedMotion: a.reducedMotion, screenReader: a.screenReader, textOnly: a.textOnly, handsFree: a.handsFree },
  };
}

/** Bookings made before signing in follow the passenger into their account. */
export async function mergeGuest(guestId: string, userId: string) {
  if (guestId === userId) return;
  await db.$transaction([
    db.booking.updateMany({ where: { userId: guestId }, data: { userId } }),
    db.conversation.updateMany({ where: { userId, active: true }, data: { active: false } }),
    db.conversation.updateMany({ where: { userId: guestId }, data: { userId } }),
    db.supportRequest.updateMany({ where: { userId: guestId }, data: { userId } }),
    db.user.deleteMany({ where: { id: guestId, role: "GUEST" } }),
  ]);
}

/** Routes this passenger has booked, most frequent first. Read from their bookings, not from a separate profile. */
export async function frequentRoutes(userId: string) {
  const rows = await db.booking.groupBy({ by: ["sourceId", "destinationId"], where: { userId, status: { in: ["CONFIRMED", "CANCELLED", "REFUNDED", "REFUND_PENDING"] } }, _count: { _all: true }, orderBy: { _count: { id: "desc" } }, take: 3 });
  return rows.map((r) => ({ source: r.sourceId, destination: r.destinationId }));
}
