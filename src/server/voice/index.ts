import { env } from "@/lib/env";
import { LANGUAGES, type LanguageCode } from "@/domain/languages";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/logger";
import { bhashini } from "./bhashini";
import { tamil } from "./tamil";
import { whisper } from "./whisper";

export interface SpeechProvider {
  readonly name: string;
  supports(task: "asr" | "tts", lang: LanguageCode): Promise<boolean>;
  /** What may have been said, best guess first. Empty when nobody spoke. `open` means the language is not known yet, and `about` is the question that was asked. */
  transcribe(wavBase64: string, lang: LanguageCode, open?: boolean, about?: string): Promise<string[]>;
  synthesize(text: string, lang: LanguageCode, gender: "male" | "female"): Promise<{ audioBase64: string; mime: string }>;
}

export interface VoiceProvider extends Omit<SpeechProvider, "supports"> {
  /** Whether the provider currently has a model for this task and language. */
  supports(task: "asr" | "tts" | "translation", from: LanguageCode, to?: LanguageCode): Promise<boolean>;
  translate(text: string, from: LanguageCode, to: LanguageCode): Promise<string>;
}

export function voiceProvider(): VoiceProvider | null {
  const e = env();
  return e.BHASHINI_USER_ID && e.BHASHINI_API_KEY && e.BHASHINI_PIPELINE_ID ? bhashini : null;
}
/** Whisper listens where it is good, the built-in voice speaks Tamil, and BHASHINI covers the rest. */
export async function speechFor(task: "asr" | "tts", lang: LanguageCode): Promise<SpeechProvider | null> {
  if (await whisper.supports(task, lang)) return whisper;
  if (await tamil.supports(task, lang)) return tamil;
  const p = voiceProvider();
  return p && (await p.supports(task, lang).catch((e) => { log.warn("voice.capability_failed", { error: e }); return false; })) ? p : null;
}
export const translationAvailable = () => voiceProvider() !== null;

export async function translate(text: string, from: LanguageCode, to: LanguageCode): Promise<string> {
  const p = voiceProvider();
  if (!p) throw new AppError("SERVICE_NOT_CONFIGURED", "Translation is not set up on this server.", 503);
  return from === to || !text.trim() ? text : p.translate(text, from, to);
}

export interface LanguageSupport { code: LanguageCode; phrases: "built-in" | "translated" | "english-only"; listen: boolean; speak: boolean }
/** What each language can do on this server right now. Browser speech is added on the client. */
export async function languageSupport(): Promise<LanguageSupport[]> {
  const p = voiceProvider();
  const ask = (...a: Parameters<VoiceProvider["supports"]>) => (p ? p.supports(...a).catch((e) => { log.warn("voice.capability_failed", { error: e }); return false; }) : Promise.resolve(false));
  return Promise.all(LANGUAGES.map(async (l) => {
    const [listen, speak, translated] = await Promise.all([speechFor("asr", l.code).then(Boolean), speechFor("tts", l.code).then(Boolean), l.builtIn ? true : ask("translation", "en", l.code)]);
    return { code: l.code, phrases: l.builtIn ? "built-in" : translated ? "translated" : "english-only", listen, speak };
  }));
}
