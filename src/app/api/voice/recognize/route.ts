import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";
import { unavailable } from "@/lib/errors";
import { rateLimit, route } from "@/lib/http";
import { speechFor } from "@/server/voice";

export const maxDuration = 30;
/** 16 kHz mono WAV, up to about a minute. The audio is passed on and never stored. */
const body = z.object({ language: z.enum(LANGUAGE_CODES), /** The language is still being asked for. */ open: z.boolean().default(false), /** The question being answered, so its likely answers are spelled correctly. */ about: z.string().max(20).default(""), audio: z.base64().min(100).max(2_800_000) });
export const POST = route({ access: "guest", body, limit: 40 }, async ({ body }) => {
  const p = await speechFor("asr", body.language);
  if (!p) throw unavailable("Speech recognition");
  // One ceiling for the whole site, so nobody can use up the free allowance on their own. Past it, browsers use their own speech.
  await rateLimit("voice:hear:day", 2000, 86_400);
  return { guesses: await p.transcribe(body.audio, body.language, body.open, body.about) };
});
