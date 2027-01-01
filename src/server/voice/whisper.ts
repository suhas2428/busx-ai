import { CITIES, cityName } from "@/domain/cities";
import type { LanguageCode } from "@/domain/languages";
import { lexicon } from "@/conversation/nlu/lexicon";
import { PHRASES } from "@/conversation/phrases";
import { env } from "@/lib/env";
import { unavailable } from "@/lib/errors";
import { fetchJson, tracked } from "@/lib/health";
import { log } from "@/lib/logger";
import { speakable } from "@/voice/speakable";
import type { SpeechProvider } from "./index";

/**
 * OpenAI's Whisper, run by Groq, which has a free plan. It only listens: speaking is left to the
 * passenger's own device, or to BHASHINI.
 */
const GROQ = "https://api.groq.com/openai/v1/audio/transcriptions";
/** The best listener first. The quicker one has an allowance of its own, so it takes over when the first is used up. */
const MODELS = ["whisper-large-v3", "whisper-large-v3-turbo"];
/** Languages both spoken by Whisper and used here. Others keep their own provider. */
const HEARS = new Set<LanguageCode>(["en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa", "ur", "ne"]);

let downUntil = 0;
/** False for a while after the key is refused or the free allowance is used up, so passengers are not kept waiting for a service that is off. */
export const whisperReady = () => Boolean(env().GROQ_API_KEY) && Date.now() > downUntil;

/**
 * Likely answers, written the way Whisper writes, so it keeps to this language and spells them correctly. It reads
 * only a couple of hundred pieces of a word, so the hint holds what suits the question that was asked. Given noise it may
 * read the hint back, so paying and telephone numbers are never in it.
 */
export function hint(lang: LanguageCode, about = ""): string {
  const p = PHRASES[lang], towns = (n: number) => CITIES.slice(0, n).map((c) => cityName(c.id, lang)).join(", ");
  if (!p) return towns(14);
  const few = (...k: string[]) => k.map((x) => p[x]).join(", "), numbers = lexicon(lang)?.nums.slice(1, 7).join(", ") ?? "";
  const likely = /DATE/.test(about) ? few("today", "tomorrow", "dayAfter") : about === "TIME" ? few("early", "morning", "afternoon", "evening", "night", "any")
    : about === "BUS_TYPE" ? ["AC sleeper", "Non-AC semi-sleeper", "AC seater"].map((t) => speakable(t, lang)).join(", ") : about === "PREFERENCES" ? few("window", "lowerBerth", "any")
    : about === "PASSENGERS" ? numbers : about === "RESULTS" ? `${numbers}, ${few("more", "cheaper")}` : /BOARDING|DROPPING/.test(about) ? `${numbers}, ${p.any}`
    : about === "SEATS" ? `L5, U3, 2A, ${few("window", "lowerBerth", "upperBerth", "any")}` : about === "PASSENGER" ? `${few("male", "female")}` : about === "DONE" ? few("trips", "helpWord") : "";
  return likely ? `${likely}. ${p.yes}. ${p.no}. ${p.change}.` : `${towns(14)}. ${p.yes}. ${p.no}. ${p.tomorrow}.`;
}

const NOISE = /^(?:thanks?(?: you)?(?: (?:so|very) much)?(?: for (?:watching|listening))?|you|bye(?: bye)?|(?:please )?(?:like and )?subscribe.*|subtitles? by.*|music|silence|நன்றி|धन्यवाद|शुक्रिया|ధన్యవాదాలు|ಧನ್ಯವಾದಗಳು|നന്ദി|ধন্যবাদ|આભાર|ਧੰਨਵਾਦ)$/iu;
/** Given silence or a passing horn, Whisper invents a polite phrase or reads its hint back. Neither was said. */
export function heardNothing(text: string, given: string): boolean {
  const t = text.replace(/[\s.,!?।♪*[\]()…"“”-]+/gu, " ").trim();
  return !t || NOISE.test(t) || (t.length > 30 && given.replace(/[\s.,]+/g, " ").includes(t));
}

interface Heard { text?: string; segments?: { no_speech_prob?: number; avg_logprob?: number }[] }
async function hear(model: string, wav: string, lang: LanguageCode, open: boolean, about: string): Promise<string> {
  const given = open ? "" : hint(lang, about), form = new FormData();
  form.set("file", new Blob([Buffer.from(wav, "base64")], { type: "audio/wav" }), "speech.wav");
  form.set("model", model); form.set("temperature", "0"); form.set("response_format", "verbose_json");
  if (!open) { form.set("language", lang); form.set("prompt", given); }
  const r = (await tracked(`voice-${model}`, () => fetchJson(GROQ, { method: "POST", timeoutMs: 10_000, headers: { authorization: `Bearer ${env().GROQ_API_KEY}` }, body: form }))) as Heard;
  // Whisper's own test for silence: probably no speech, and unsure of the words.
  if (r.segments?.length && r.segments.every((s) => (s.no_speech_prob ?? 0) > 0.6 && (s.avg_logprob ?? 0) < -1)) return "";
  const text = r.text?.trim() ?? "";
  return heardNothing(text, given) ? "" : text;
}

export const whisper: SpeechProvider = {
  name: "Whisper, run by Groq",
  async supports(task, lang) { return task === "asr" && whisperReady() && HEARS.has(lang); },
  async transcribe(wav, lang, open = false, about = "") {
    let spent = 0;
    for (const model of MODELS) {
      try { const text = await hear(model, wav, lang, open, about); return text ? [text] : []; }
      catch (e) {
        // A wrong or withdrawn key. Asking again at once would not help.
        if (/returned 40[13]\b/.test(String(e))) { downUntil = Date.now() + 12e4; log.warn("voice.key_refused", { error: e }); break; }
        // Both allowances used up: for this minute, or for the day.
        if (/returned 429\b/.test(String(e)) && ++spent === MODELS.length) downUntil = Date.now() + (/per minute/i.test(String(e)) ? 3e4 : 9e5);
      }
    }
    throw unavailable("Speech recognition");
  },
  async synthesize() { throw unavailable("Speech"); },
};
