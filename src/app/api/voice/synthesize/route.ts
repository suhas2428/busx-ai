import { z } from "zod";
import { LANGUAGE_CODES } from "@/domain/languages";
import { unavailable } from "@/lib/errors";
import { route } from "@/lib/http";
import { voiceProvider } from "@/server/voice";

export const maxDuration = 30;
const body = z.object({ language: z.enum(LANGUAGE_CODES), text: z.string().trim().min(1).max(1500), gender: z.enum(["male", "female"]).default("female") });
export const POST = route({ access: "guest", body, limit: 60 }, async ({ body }) => {
  const p = voiceProvider();
  if (!p) throw unavailable("Speech");
  const r = await p.synthesize(body.text, body.language, body.gender);
  return new Response(new Uint8Array(Buffer.from(r.audioBase64, "base64")), { headers: { "content-type": r.mime, "cache-control": "no-store" } });
});
