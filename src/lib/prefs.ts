import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";

/** Device settings. Kept in a cookie so the first paint already has the right theme and text size. */
export const PrefsSchema = z.object({
  language: z.enum(LANGUAGE_CODES).nullable().catch(null),
  theme: z.enum(["dark", "light", "contrast"]).catch("dark"),
  textScale: z.number().min(0.875).max(2).catch(1),
  reducedMotion: z.boolean().catch(false),
  /** The passenger's own screen reader speaks, so the assistant's voice stays quiet. */
  screenReader: z.boolean().catch(false),
  textOnly: z.boolean().catch(false),
  /** Listen again after each reply, once the microphone has been allowed. */
  handsFree: z.boolean().catch(true),
  speechRate: z.number().min(0.5).max(2).catch(1),
  voiceGender: z.enum(["male", "female"]).catch("female"),
  introSeen: z.boolean().catch(false),
});
export type Prefs = z.infer<typeof PrefsSchema>;
export const PREFS_COOKIE = "busx_prefs";

export function readPrefs(raw: string | undefined): Prefs {
  let v: unknown = {};
  try { v = raw ? JSON.parse(decodeURIComponent(raw)) : {}; } catch { /* a damaged cookie falls back to defaults */ }
  return PrefsSchema.parse(typeof v === "object" && v ? v : {});
}
