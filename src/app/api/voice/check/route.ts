import { unavailable } from "@/lib/errors";
import { rateLimit, route } from "@/lib/http";
import { speechFor } from "@/server/voice";

export const maxDuration = 30;
const SAID = { ta: "நாளை மாலை சென்னை", en: "Tomorrow evening to Chennai" };
const seen = new Map<string, { at: number; result: object }>();

/** Listens to a recorded sentence read by a computer voice. Shows whether the live listener works and how long it takes. Holds no passenger data. */
export const GET = route({ access: "public", limit: 12 }, async ({ req }) => {
  const lang = req.nextUrl.searchParams.get("language") === "en" ? "en" : "ta", hit = seen.get(lang);
  if (hit && Date.now() - hit.at < 3e5) return hit.result;
  const p = await speechFor("asr", lang);
  if (!p) return { language: lang, listener: null };
  await rateLimit("voice:check", 40, 3600);
  const r = await fetch(new URL(`/voice-check/${lang}.wav`, req.nextUrl.origin));
  if (!r.ok) throw unavailable("The recorded sentence");
  const wav = Buffer.from(await r.arrayBuffer()).toString("base64"), t = Date.now();
  const heard = await p.transcribe(wav, lang).catch(() => null);
  const result = { language: lang, listener: p.name, said: SAID[lang], heard, ms: Date.now() - t };
  if (heard?.length) seen.set(lang, { at: Date.now(), result });
  return result;
});
