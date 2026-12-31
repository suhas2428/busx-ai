import { z } from "zod";
import { db } from "./db";

export const SettingsSchema = z.object({
  seatHoldMinutes: z.number().int().min(5).max(30),
  serviceFeePaise: z.number().int().min(0).max(50000),
  bookingWindowDays: z.number().int().min(7).max(180),
  conversationRetentionDays: z.number().int().min(1).max(365),
  passengerRetentionDays: z.number().int().min(30).max(730),
  supportPhone: z.string().max(20),
  bookingsEnabled: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
const DEFAULTS: Settings = {
  seatHoldMinutes: 15, serviceFeePaise: 2000, bookingWindowDays: 60,
  conversationRetentionDays: 30, passengerRetentionDays: 180, supportPhone: "", bookingsEnabled: true,
};

export async function getSettings(): Promise<Settings> {
  const rows = await db.appSetting.findMany();
  const parsed = SettingsSchema.safeParse({ ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) });
  return parsed.success ? parsed.data : DEFAULTS;
}
export async function saveSettings(patch: Partial<Settings>) {
  await db.$transaction(Object.entries(patch).map(([key, value]) =>
    db.appSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } })));
}
