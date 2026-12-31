import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";
import { unavailable } from "@/lib/errors";
import { rateLimit, route } from "@/lib/http";
import { speechFor } from "@/server/voice";

export const maxDuration = 30;
const body = z.object({ language: z.enum(LANGUAGE_CODES), text: z.string().trim().min(1).max(1500), gender: z.enum(["male", "female"]).default("female") });
export const POST = route({ access: "guest", body, limit: 120 }, async ({ body }) => {
  const p = await speechFor("tts", body.language);
  if (!p) throw unavailable("Speech");
  await rateLimit("voice:say:day", 3000, 86_400);
  const r = await p.synthesize(body.text, body.language, body.gender);
  return new Response(new Uint8Array(Buffer.from(r.audioBase64, "base64")), { headers: { "content-type": r.mime, "cache-control": "no-store" } });
});
