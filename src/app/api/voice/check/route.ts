import { LANGUAGES } from "@/domain/languages";
import { PHRASES } from "@/conversation/phrases";
import { rateLimit, route } from "@/lib/http";
import { restored, say, TTS_MODELS, whisper } from "@/server/voice/whisper";

export const maxDuration = 60;
const seen = new Map<string, { at: number; result: object }>();

/** Says a fixed sentence, then listens to it. Shows whether the live voice works and how long it takes. Holds no passenger data. */
export const GET = route({ access: "public", limit: 12 }, async ({ req }) => {
  const lang = LANGUAGES.find((l) => l.builtIn && l.code === req.nextUrl.searchParams.get("language"))?.code ?? "ta";
  const hit = seen.get(lang);
  if (hit && Date.now() - hit.at < 3e5) return hit.result;
  await rateLimit("voice:check", 40, 3600);
  const text = PHRASES[lang]!.askFrom;
  const voices = await Promise.all(TTS_MODELS.map(async (model) => {
    const t = Date.now();
    try { const r = await say(text, lang, "female", model); return { model, ms: Date.now() - t, kb: Math.round(r.audioBase64.length * 0.75 / 1024), audio: r.audioBase64 }; }
    catch (e) { return { model, ms: Date.now() - t, failed: /returned (\d+)/.exec(String(e))?.[1] ?? "no answer" }; }
  }));
  const audio = voices.find((v) => "audio" in v && v.audio)?.audio, t = Date.now();
  if (audio) await restored();
  const heard = audio ? await whisper.transcribe(audio, lang).catch(() => null) : null;
  const result = { language: lang, said: text, heard, listenMs: Date.now() - t, voices: voices.map((v) => ({ ...v, audio: undefined })) };
  if (heard) seen.set(lang, { at: Date.now(), result });
  return result;
});
