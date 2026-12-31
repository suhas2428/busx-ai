import { language, type LanguageCode } from "@/domain/languages";
import { api } from "@/lib/api";
import { MicrophoneController, type MicError } from "./MicrophoneController";
import type { Engine } from "./LanguageService";
import { recognitionCtor, type Recognition } from "./webSpeech";

export type HearError = MicError | "aborted" | "silence" | "network" | "service";
export interface Heard { text: string; confidence?: number }
export interface Listener { interim(text: string): void; speech(): void; thinking(): void }

/** Hears one utterance. The rest of the app does not know which engine is used. */
export class SpeechRecognitionService {
  private stopper: (() => void) | null = null;
  constructor(private mic: MicrophoneController) {}

  async listen(engine: Engine, lang: LanguageCode, on: Listener): Promise<Heard> {
    this.cancel();
    if (engine === "server") return this.viaServer(lang, on);
    if (engine === "browser") return this.viaBrowser(lang, on);
    throw fail("unsupported");
  }
  cancel() { this.stopper?.(); this.stopper = null; }

  private async viaServer(lang: LanguageCode, on: Listener): Promise<Heard> {
    const c = new AbortController();
    this.stopper = () => c.abort();
    const audio = await this.mic.recordUtterance(c.signal, on.speech);
    if (c.signal.aborted) throw fail("aborted");
    if (!audio) throw fail("silence");
    on.thinking();
    try {
      const { text } = await api<{ text: string }>("/api/voice/recognize", { body: { language: lang, audio }, signal: c.signal });
      if (!text) throw fail("silence");
      return { text };
    } catch (e) { throw (e as { hear?: string }).hear ? e : fail(c.signal.aborted ? "aborted" : navigator.onLine ? "service" : "network"); }
  }

  private async viaBrowser(lang: LanguageCode, on: Listener): Promise<Heard> {
    const Ctor = recognitionCtor();
    if (!Ctor) throw fail("unsupported");
    // Phones give the microphone to one user at a time, so the loudness meter is only opened on computers.
    if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) await this.mic.open();
    return new Promise<Heard>((resolve, reject) => {
      const r: Recognition = new Ctor();
      Object.assign(r, { lang: language(lang).locale, interimResults: true, continuous: false, maxAlternatives: 1 });
      let final: Heard | null = null, latest = "", err: string | null = null;
      this.stopper = () => { err = "aborted"; r.abort(); };
      r.onspeechstart = on.speech;
      r.onresult = (e) => {
        let text = "", conf = 1, done = true;
        for (let i = 0; i < e.results.length; i++) { text += e.results[i][0].transcript; conf = Math.min(conf, e.results[i][0].confidence); done &&= e.results[i].isFinal; }
        latest = text.trim();
        on.interim(latest);
        // Some browsers always report 0, which means "unknown" rather than "unsure".
        if (done) final = { text: latest, confidence: conf > 0 ? conf : undefined };
      };
      r.onerror = (e) => { err ??= e.error; };
      r.onend = () => {
        if (err === "aborted") return reject(fail("aborted"));
        if (final?.text) return resolve(final);
        if (latest) return resolve({ text: latest });
        reject(fail(err === "not-allowed" || err === "service-not-allowed" ? "denied" : err === "network" ? "network" : err === "audio-capture" ? "missing" : err === "language-not-supported" ? "unsupported" : "silence"));
      };
      try { r.start(); } catch { reject(fail("busy")); }
    });
  }
}
const fail = (hear: HearError) => Object.assign(new Error(hear), { hear });
