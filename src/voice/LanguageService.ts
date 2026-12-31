import { language, type LanguageCode } from "@/domain/languages";
import { api } from "@/lib/api";
import { recognitionCtor } from "./webSpeech";

export type Engine = "server" | "browser" | null;
interface ServerLanguage { code: LanguageCode; listen: boolean; speak: boolean; phrases: "built-in" | "translated" | "english-only" }

/** Knows which engine can hear and speak each language on this device, right now. */
export class LanguageService {
  private server: Map<LanguageCode, ServerLanguage> | null = null;
  provider: string | null = null;
  private mute = new Set<LanguageCode>();

  async load() {
    if (this.server) return;
    try {
      const r = await api<{ provider: string | null; languages: ServerLanguage[] }>("/api/voice/language");
      this.provider = r.provider;
      this.server = new Map(r.languages.map((l) => [l.code, l]));
    } catch { /* the browser's own voices still work */ }
  }
  /** Voices load late in some browsers, so this is read each time. */
  voices(code: LanguageCode): SpeechSynthesisVoice[] {
    if (typeof speechSynthesis === "undefined") return [];
    const base = language(code).locale.split("-")[0];
    return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").split("-")[0] === base);
  }
  listen(code: LanguageCode): Engine {
    if (this.server?.get(code)?.listen) return "server";
    // Browsers do not list the languages they can hear. Chrome covers the built-in ten plus Urdu and Nepali.
    return recognitionCtor() && (language(code).builtIn || code === "ur" || code === "ne") ? "browser" : null;
  }
  speak(code: LanguageCode): Engine {
    if (this.server?.get(code)?.speak) return "server";
    if (typeof speechSynthesis === "undefined" || this.mute.has(code)) return null;
    // Phones often list no voices until something is spoken, yet still speak when given only a language.
    return this.voices(code).length || !speechSynthesis.getVoices().length ? "browser" : null;
  }
  /** Remembers that a language could not be spoken, so replies are shown and read by a screen reader instead. */
  silent(code: LanguageCode) { this.mute.add(code); }
  /** New voices have arrived: everything is worth trying again. */
  refresh() { this.mute.clear(); }
  phrases(code: LanguageCode) { return this.server?.get(code)?.phrases ?? (language(code).builtIn ? "built-in" : "english-only"); }
}
