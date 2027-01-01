import { language, type LanguageCode } from "@/domain/languages";
import { api } from "@/lib/api";
import { MicrophoneController, type MicError } from "./MicrophoneController";
import type { Engine } from "./LanguageService";
import { recognitionCtor, type Recognition } from "./webSpeech";

export type HearError = MicError | "aborted" | "silence" | "network" | "service";
/** What was heard, best guess first. The server picks the guess that answers the question it asked. */
export interface Heard { text: string; guesses: string[]; confidence?: number }
export interface Listener { interim(text: string): void; thinking(): void }

/** Hears one utterance. The rest of the app does not know which engine is used. */
export class SpeechRecognitionService {
  private stopper: (() => void) | null = null;
  private voiceAt = 0;
  private browser = false;
  constructor(private mic: MicrophoneController) {}

  /** `patience` is how long a pause may last, in milliseconds, before the answer counts as finished. */
  async listen(engine: Engine, lang: LanguageCode, on: Listener, patience = 900, /** The language is still being asked for. */ open = false, /** The question being answered. */ about = ""): Promise<Heard> {
    this.cancel();
    this.browser = engine === "browser";
    if (engine === "server") return this.viaServer(lang, on, patience, open, about);
    if (engine === "browser") return this.viaBrowser(lang, on, patience);
    throw fail("unsupported");
  }
  cancel() { this.stopper?.(); this.stopper = null; }
  /** Loudness for the picture. The browser's own recogniser does not report it, so its line moves as words arrive. */
  level() { return this.browser ? Math.max(0.06, 0.6 - (performance.now() - this.voiceAt) / 900) : this.mic.level(); }

  private async viaServer(lang: LanguageCode, on: Listener, patience: number, open: boolean, about: string): Promise<Heard> {
    const c = new AbortController();
    this.stopper = () => c.abort();
    const audio = await this.mic.recordUtterance(c.signal, () => undefined, { waitMs: 9000, silenceMs: patience + 200, maxMs: 30_000 });
    if (c.signal.aborted) throw fail("aborted");
    if (!audio) throw fail("silence");
    on.thinking();
    try {
      const { guesses } = await api<{ guesses: string[] }>("/api/voice/recognize", { body: { language: lang, audio, open, about }, signal: AbortSignal.any([c.signal, AbortSignal.timeout(15_000)]) });
      if (!guesses.length) throw fail("silence");
      return { text: guesses[0], guesses };
    } catch (e) { throw (e as { hear?: string }).hear ? e : fail(c.signal.aborted ? "aborted" : navigator.onLine ? "service" : "network"); }
  }

  private viaBrowser(lang: LanguageCode, on: Listener, patience: number): Promise<Heard> {
    const Ctor = recognitionCtor();
    if (!Ctor) return Promise.reject(fail("unsupported"));
    // Nothing else may hold the microphone here: a second stream makes the recogniser miss words, or hear nothing at all.
    this.mic.close();
    return new Promise<Heard>((resolve, reject) => {
      const r: Recognition = new Ctor();
      // Computers cut an answer off at the first short pause unless told to go on. Phones repeat words in that mode, and wait longer anyway.
      const phone = /Android|iPhone|iPad/i.test(navigator.userAgent);
      Object.assign(r, { lang: language(lang).locale, interimResults: true, continuous: !phone, maxAlternatives: 5 });
      let heard: Heard | null = null, err: string | null = null, settled = false, timer: ReturnType<typeof setTimeout>;
      const end = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err === "aborted") return reject(fail("aborted"));
        if (heard?.text) return resolve(heard);
        reject(fail(err === "not-allowed" || err === "service-not-allowed" ? "denied" : err === "network" ? "network" : err === "audio-capture" ? "missing" : err === "language-not-supported" ? "unsupported" : "silence"));
      };
      // Asked to stop, a recogniser should end by itself. If it does not, it is dropped.
      const finish = () => { try { r.stop(); } catch { /* already over */ } setTimeout(() => { if (!settled) { r.onend = null; r.abort(); end(); } }, 1500); };
      const wait = (ms: number) => { clearTimeout(timer); timer = setTimeout(finish, ms); };
      this.stopper = () => { err = "aborted"; r.abort(); end(); };
      r.onspeechstart = () => { this.voiceAt = performance.now(); };
      r.onresult = (e) => {
        this.voiceAt = performance.now();
        const parts = Array.from({ length: e.results.length }, (_, i) => e.results[i]), last = parts[parts.length - 1];
        const lead = parts.slice(0, -1).map((p) => p[0].transcript).join(" ");
        const guesses = [...new Set(Array.from({ length: last.length }, (_, i) => `${lead} ${last[i].transcript}`.replace(/\s+/g, " ").trim()))].filter(Boolean);
        // Some browsers always report 0, which means "unknown" rather than "unsure".
        const sure = Math.min(...parts.map((p) => p[0].confidence)), done = parts.every((p) => p.isFinal);
        if (guesses.length) heard = { text: guesses[0], guesses, confidence: done && sure > 0 ? sure : undefined };
        on.interim(guesses[0] ?? "");
        wait(done ? patience : 2600);
      };
      r.onerror = (e) => { err ??= e.error; };
      r.onend = end;
      try { r.start(); wait(12_000); } catch { settled = true; reject(fail("busy")); }
    });
  }
}
const fail = (hear: HearError) => Object.assign(new Error(hear), { hear });
