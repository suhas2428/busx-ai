import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";

/** Device settings. Kept in a cookie so the first paint already has the right theme and text size. */
export const PrefsSchema = z.object({
  language: z.enum(LANGUAGE_CODES).nullable().catch(null),
  theme: z.enum(["dark", "light", "contrast"]).catch("light"),
  textScale: z.number().min(0.875).max(2).catch(1),
  reducedMotion: z.boolean().catch(false),
  /** The passenger's own screen reader speaks, so the assistant's voice stays quiet. */
  screenReader: z.boolean().catch(false),
  textOnly: z.boolean().catch(false),
  /** Listen by itself after each reply, once the microphone has been allowed. */
  handsFree: z.boolean().catch(true),
  speechRate: z.number().min(0.5).max(2).catch(1),
  voiceGender: z.enum(["male", "female"]).catch("female"),
  /** A particular device voice, chosen in settings. Empty means the clearest one found. */
  voiceName: z.string().max(120).catch(""),
  /** The passenger has started a spoken conversation on this device before, and allowed the microphone. */
  voiceStarted: z.boolean().catch(false),
  /** Cookies from before the light booking pages hold "dark" as the old default, not as a choice. */
  v: z.literal(2).catch(2),
});
export type Prefs = z.infer<typeof PrefsSchema>;
export const PREFS_COOKIE = "busx_prefs";

export function readPrefs(raw: string | undefined): Prefs {
  let v: unknown = {};
  try { v = raw ? JSON.parse(decodeURIComponent(raw)) : {}; } catch { /* a damaged cookie falls back to defaults */ }
  const p = (typeof v === "object" && v ? v : {}) as Record<string, unknown>;
  return PrefsSchema.parse(p.v === 2 || p.theme !== "dark" ? p : { ...p, theme: "light" });
}
