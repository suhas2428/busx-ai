import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";
import { unavailable } from "@/lib/errors";
import { route } from "@/lib/http";
import { voiceProvider } from "@/server/voice";

export const maxDuration = 30;
/** 16 kHz mono WAV, up to about a minute. The audio is passed on and never stored. */
const body = z.object({ language: z.enum(LANGUAGE_CODES), audio: z.base64().min(100).max(2_800_000) });
export const POST = route({ access: "guest", body, limit: 40 }, async ({ body }) => {
  const p = voiceProvider();
  if (!p) throw unavailable("Speech recognition");
  return { text: await p.transcribe(body.audio, body.language) };
});
