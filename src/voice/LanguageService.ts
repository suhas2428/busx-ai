import { language, type LanguageCode } from "@/domain/languages";
import { api } from "@/lib/api";
import { canBorrow } from "./borrow";
import { recognitionCtor } from "./webSpeech";

/** "borrowed" is a Hindi voice reading another language written in Hindi letters. */
export type Engine = "server" | "browser" | "borrowed" | null;
interface ServerLanguage { code: LanguageCode; listen: boolean; speak: boolean; phrases: "built-in" | "translated" | "english-only" }

/** Knows which engine can hear and speak each language on this device, right now. */
export class LanguageService {
  private server: Map<LanguageCode, ServerLanguage> | null = null;
  provider: string | null = null;
  private mute = new Set<LanguageCode>();
  private loading: Promise<void> | null = null;
  private rest = { listen: 0, speak: 0 };
  private wait = { listen: 60_000, speak: 60_000 };

  load() { return (this.loading ??= this.fetch()); }
  /** What the server offers, if it answers soon. A slow line must not hold up the first words. */
  ready() { return Promise.race([this.load(), new Promise<void>((r) => setTimeout(r, 2500))]); }
  private async fetch() {
    try {
      const r = await api<{ provider: string | null; languages: ServerLanguage[] }>("/api/voice/language");
      this.provider = r.provider;
      this.server = new Map(r.languages.map((l) => [l.code, l]));
    } catch { this.loading = null; /* the browser's own voices still work */ }
  }
  /** Voices load late in some browsers, so this is read each time. */
  voices(code: LanguageCode): SpeechSynthesisVoice[] {
    if (typeof speechSynthesis === "undefined") return [];
    const base = language(code).locale.split("-")[0];
    return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").split("-")[0] === base);
  }
  listen(code: LanguageCode): Engine {
    // Browsers do not list the languages they can hear. Chrome covers the built-in ten plus Urdu and Nepali.
    const own = recognitionCtor() && (language(code).builtIn || code === "ur" || code === "ne") ? "browser" : null;
    return this.server?.get(code)?.listen && (!own || Date.now() > this.rest.listen) ? "server" : own;
  }
  speak(code: LanguageCode): Engine {
    const own = this.device(code);
    return this.server?.get(code)?.speak && (!own || Date.now() > this.rest.speak) ? "server" : own;
  }
  /** The voice this device has of its own. */
  device(code: LanguageCode): Engine {
    if (typeof speechSynthesis === "undefined") return null;
    // Phones often list no voices until something is spoken, yet still speak when given only a language.
    if (!this.mute.has(code) && (this.voices(code).length || !speechSynthesis.getVoices().length)) return "browser";
    return canBorrow(code) && !this.mute.has("hi") && this.voices("hi").length ? "borrowed" : null;
  }
  /**
   * The online service did not answer. The device takes over for a while, if it can. Every new try that
   * fails costs the passenger an answer they must say again, so the second one is an hour later.
   */
  failed(task: "listen" | "speak") { this.rest[task] = Date.now() + this.wait[task]; this.wait[task] = 3_600_000; }
  /** Remembers that a language could not be spoken, so replies are shown and read by a screen reader instead. */
  silent(code: LanguageCode) { this.mute.add(code); }
  /** New voices have arrived: everything is worth trying again. */
  refresh() { this.mute.clear(); }
  phrases(code: LanguageCode) { return this.server?.get(code)?.phrases ?? (language(code).builtIn ? "built-in" : "english-only"); }
}
