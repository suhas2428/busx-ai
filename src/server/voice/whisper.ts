import { getVercelOidcToken } from "@vercel/oidc";
import { CITIES, cityName } from "@/domain/cities";
import { language, type LanguageCode } from "@/domain/languages";
import { PHRASES } from "@/conversation/phrases";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { unavailable } from "@/lib/errors";
import { fetchJson, tracked } from "@/lib/health";
import { log } from "@/lib/logger";
import { sentences, speakable } from "@/voice/speakable";
import type { SpeechProvider } from "./index";

/**
 * Whisper hears and a neural voice speaks, both through Vercel AI Gateway.
 * On Vercel the deployment signs in by itself, so there is no key to keep.
 */
const GATEWAY = "https://ai-gateway.vercel.sh/v4/ai";
const WHISPER = "openai/whisper-1", SECOND = "openai/gpt-transcribe";
/** Languages both listed as spoken by Whisper and used here. Others keep their own provider. */
const HEARS = new Set<LanguageCode>(["en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa", "ur", "ne"]);
/** Whisper is weak in these, so the second opinion comes first. */
const WEAK = new Set<LanguageCode>(["te", "ml", "bn", "gu", "pa"]);
const VOICE = { female: "Kore", male: "Charon" };
const MANNER = "Speak clearly and warmly, like a patient travel assistant helping someone over the phone. Read exactly what is written";

let downUntil = 0;
/** False for a while after the gateway refuses us, so passengers are not kept waiting for a service that is off. */
export const whisperReady = () => Boolean(env().AI_GATEWAY_API_KEY || process.env.VERCEL) && Date.now() > downUntil;

const REFUSED = /returned 40[123]\b/;
let asked = 0, asking: Promise<boolean> | null = null;
/** One server learning that the account is refused is enough: the others read it from the health record. It holds until a recheck succeeds. */
function refusedElsewhere(): Promise<boolean> {
  if (asking && Date.now() - asked < 30_000) return asking;
  asked = Date.now();
  return (asking = (async () => {
    const bad = await db.serviceHealth.findMany({ where: { service: { startsWith: "voice-" }, ok: false } }).catch(() => []);
    if (!bad.some((s) => REFUSED.test(s.lastError ?? ""))) return false;
    downUntil = Date.now() + 12e4;
    return true;
  })());
}

async function call(kind: "transcription" | "speech", model: string, body: object, timeoutMs: number): Promise<Record<string, unknown>> {
  const token = env().AI_GATEWAY_API_KEY ?? (await getVercelOidcToken().catch(() => null));
  if (!token) { downUntil = Date.now() + 12e4; throw unavailable("Speech"); }
  try {
    return (await tracked(`voice-${model.split("/")[1]}`, () => fetchJson(`${GATEWAY}/${kind}-model`, {
      method: "POST", timeoutMs, body: JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "ai-gateway-protocol-version": "0.0.1", [`ai-${kind}-model-specification-version`]: "4", "ai-model-id": model },
    }))) as Record<string, unknown>;
  } catch (e) {
    // Not signed in, no credit left, or not allowed. Trying again at once would not help.
    if (REFUSED.test(String(e))) { downUntil = Date.now() + 12e4; asking = null; log.warn("voice.gateway_refused", { error: e }); }
    throw e;
  }
}

/** Written the way Whisper writes, so it keeps to this language and spells the towns correctly. */
export function hint(lang: LanguageCode): string {
  const p = PHRASES[lang], towns = CITIES.slice(0, 14).map((c) => cityName(c.id, lang)).join(", ");
  return p ? `${towns}. ${p.yes}. ${p.no}. ${p.tomorrow}.` : towns;
}

const NOISE = /^(?:thanks?(?: you)?(?: (?:so|very) much)?(?: for (?:watching|listening))?|you|bye(?: bye)?|(?:please )?(?:like and )?subscribe.*|subtitles? by.*|music|silence|நன்றி|धन्यवाद|शुक्रिया|ధన్యవాదాలు|ಧನ್ಯವಾದಗಳು|നന്ദി|ধন্যবাদ|આભાર|ਧੰਨਵਾਦ)$/iu;
/** Given silence or a passing horn, Whisper invents a polite phrase or reads its hint back. Neither was said. */
export function heardNothing(text: string, given: string): boolean {
  const t = text.replace(/[\s.,!?।♪*[\]()…"“”-]+/gu, " ").trim();
  return !t || NOISE.test(t) || (t.length > 30 && given.replace(/[\s.,]+/g, " ").includes(t));
}

async function hear(model: string, wav: string, lang: LanguageCode, open: boolean): Promise<string> {
  const given = open ? "" : hint(lang);
  const openai = model === WHISPER
    ? { temperature: 0, ...(!open && { language: lang, prompt: given }) }
    // People mix English into every Indian language: "no need", "tomorrow evening", "window seat".
    : { ...(!open && { languages: lang === "en" ? ["en"] : [lang, "en"] }) };
  const r = await call("transcription", model, { audio: wav, mediaType: "audio/wav", providerOptions: { openai } }, 12_000);
  const text = typeof r.text === "string" ? r.text.trim() : "";
  return heardNothing(text, given) ? "" : text;
}

/** Sentences that are the same for everyone, by language. Only these are kept: the rest may hold someone's name or number. */
const fixed = new Map<LanguageCode, Set<string>>();
const kept = new Map<string, { audioBase64: string; mime: string }>();
function same(text: string, lang: LanguageCode) {
  if (!fixed.has(lang)) fixed.set(lang, new Set(Object.values(PHRASES[lang] ?? {}).filter((p) => !p.includes("{")).flatMap((p) => sentences(speakable(p, lang)))));
  return fixed.get(lang)!.has(text);
}

export const TTS_MODELS = ["google/gemini-3.8-flash-lite-tts", "google/gemini-3.8-flash-tts"] as const;
export async function say(text: string, lang: LanguageCode, gender: "male" | "female", model: string = TTS_MODELS[0]) {
  const r = await call("speech", model, { text, voice: VOICE[gender], language: language(lang).locale, instructions: MANNER, outputFormat: "wav" }, 20_000);
  if (typeof r.audio !== "string" || !r.audio) throw new Error("The voice returned no audio");
  return { audioBase64: r.audio, mime: "audio/wav" };
}

/** Clears a refusal that is over, such as once the account has credit again. */
export async function restored() { downUntil = 0; asking = null; await db.serviceHealth.deleteMany({ where: { service: { startsWith: "voice-" }, ok: false } }); }
/** Tries a refused service with one short word, so passengers never have to be the ones who find out. */
export async function recheck(): Promise<void> {
  const refused = await db.serviceHealth.count({ where: { service: { startsWith: "voice-" }, ok: false, lastError: { contains: "returned 40" } } });
  if (refused) await say("Yes.", "en", "female").then(restored, () => undefined);
}

export const whisper: SpeechProvider = {
  name: "OpenAI's Whisper",
  async supports(_task, lang) { return whisperReady() && HEARS.has(lang) && !(await refusedElsewhere()); },
  /** Two listeners hear the same words. The conversation then uses whichever answer fits the question. */
  async transcribe(wav, lang, open = false) {
    const order = WEAK.has(lang) || open ? [SECOND, WHISPER] : [WHISPER, SECOND];
    const jobs = order.map((m) => hear(m, wav, lang, open));
    const first = await Promise.any(jobs).catch(() => { throw unavailable("Speech recognition"); });
    // The slower one gets a moment more. The passenger should not wait long for a second opinion.
    const all = await Promise.all(jobs.map((j) => Promise.race([j.catch(() => ""), new Promise<string>((r) => setTimeout(r, first ? 1200 : 6000, ""))])));
    return [...new Set(all.filter(Boolean))];
  },
  async synthesize(text, lang, gender) {
    const key = `${lang}:${gender}:${text}`, hit = kept.get(key);
    if (hit) return hit;
    const r = await say(text, lang, gender);
    if (same(text, lang)) { if (kept.size >= 80) kept.delete(kept.keys().next().value!); kept.set(key, r); }
    return r;
  },
};
