import { unavailable } from "@/lib/errors";
import { rateLimit, route } from "@/lib/http";
import { speechFor } from "@/server/voice";
import { speakable } from "@/voice/speakable";

export const maxDuration = 30;
const SAID = { ta: "நாளை மாலை சென்னை", en: "Tomorrow evening to Chennai" };
/** What the Tamil voice reads to the listener with `?voice=1` to `?voice=6`. */
const READ = ["நீங்கள் சென்னை நகரிலிருந்து மதுரை நகருக்குப் பயணம் செய்கிறீர்கள். இது சரியா?", "எத்தனை பேர் பயணம் செய்கிறீர்கள்?", "புறப்பாடு 8:35 AM, வருகை 4:35 PM. கட்டணம் 740 ரூபாய்.", "1, Chennai Central Bus Stand, 5:50 AM.", "இருக்கை எண்ணைச் சொல்லுங்கள், அல்லது ஜன்னல் இருக்கை, கீழ் படுக்கை என்று கேளுங்கள்.", "வாழ்த்துகள்! உங்கள் பேருந்து டிக்கெட் பதிவாகிவிட்டது."];
const seen = new Map<string, { at: number; result: object }>();

/**
 * Listens to a recorded sentence read by a computer voice, or, with `?voice=`, to this server's own Tamil voice. Shows whether
 * the live listener works, whether the voice can be understood, and how long each takes. Holds no passenger data.
 */
export const GET = route({ access: "public", limit: 12 }, async ({ req }) => {
  const q = req.nextUrl.searchParams, lang = q.get("language") === "en" ? "en" : "ta", read = lang === "ta" ? READ[Number(q.get("voice")) - 1] : undefined;
  const key = read ?? lang, hit = seen.get(key);
  if (hit && Date.now() - hit.at < 3e5) return hit.result;
  const [ears, mouth] = await Promise.all([speechFor("asr", lang), read ? speechFor("tts", lang) : null]);
  if (!ears && !mouth) return { language: lang, listener: null };
  await rateLimit("voice:check", 40, 3600);
  let wav: string, spoke: object | undefined;
  if (read && mouth) {
    const t = Date.now(), gender = Number(q.get("voice")) % 2 ? "female" : "male";
    wav = (await mouth.synthesize(speakable(read, lang), lang, gender)).audioBase64;
    spoke = { voice: mouth.name, gender, ms: Date.now() - t, seconds: Math.round((wav.length * 0.75) / 441) / 100 };
  } else {
    const r = await fetch(new URL(`/voice-check/${lang}.wav`, req.nextUrl.origin));
    if (!r.ok) throw unavailable("The recorded sentence");
    wav = Buffer.from(await r.arrayBuffer()).toString("base64");
  }
  const t = Date.now(), heard = ears ? await ears.transcribe(wav, lang).catch(() => null) : null;
  const result = { language: lang, listener: ears?.name ?? null, said: read ?? SAID[lang], spoke, heard, ms: Date.now() - t };
  if (heard?.length) seen.set(key, { at: Date.now(), result });
  return result;
});
