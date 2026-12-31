import { language, type LanguageCode } from "@/domain/languages";
import type { LanguageService } from "./LanguageService";
import { rankVoices, sentences, speakable } from "./speakable";

export interface SpeakOptions { rate: number; gender: "male" | "female"; voice?: string }
/** "blocked" means the browser wants a tap or a key press before any page may make sound. */
export type Spoken = "done" | "stopped" | "blocked" | "failed";

/** Speaks one sentence at a time, so it can be paused, stopped and restarted cleanly. */
export class SpeechSynthesisService {
  private run = 0;
  private audio: HTMLAudioElement | null = null;
  /** Chrome forgets an utterance that nothing points to, and then never says it has ended. */
  private current: SpeechSynthesisUtterance | null = null;
  private stopped = 0;
  paused = false;
  constructor(private langs: LanguageService) {}

  available(lang: LanguageCode) { return this.langs.speak(lang) !== null; }

  async speak(text: string, lang: LanguageCode, o: SpeakOptions): Promise<Spoken> {
    this.stop();
    const id = ++this.run;
    const engine = this.langs.speak(lang);
    if (!engine) return "failed";
    for (const s of sentences(speakable(text, lang))) {
      const r = await (engine === "server" ? this.viaServer(s, lang, o).catch(() => this.viaBrowser(s, lang, o)) : this.viaBrowser(s, lang, o));
      if (id !== this.run) return "stopped";
      if (r !== "done") return r;
    }
    return "done";
  }
  stop() {
    this.run++;
    this.paused = false;
    this.audio?.pause();
    this.audio?.dispatchEvent(new Event("busx-stop"));
    this.audio = null;
    if (typeof speechSynthesis === "undefined") return;
    if (this.current || speechSynthesis.speaking) this.stopped = performance.now();
    this.current = null;
    speechSynthesis.cancel();
  }
  pause() { this.paused = true; if (this.audio) this.audio.pause(); else speechSynthesis.pause(); }
  resume() { this.paused = false; if (this.audio) void this.audio.play(); else speechSynthesis.resume(); }

  private async viaBrowser(text: string, lang: LanguageCode, o: SpeakOptions): Promise<Spoken> {
    if (typeof speechSynthesis === "undefined") return "failed";
    const id = this.run, locale = language(lang).locale, voices = rankVoices(this.langs.voices(lang), locale, o.gender, o.voice);
    // Chrome drops words spoken straight after a cancel. Otherwise there is no wait, because Safari needs this call inside the tap itself.
    const since = performance.now() - this.stopped;
    if (this.stopped && since < 120) { await new Promise((r) => setTimeout(r, 120 - since)); if (id !== this.run) return "stopped"; }
    let r: Spoken = "failed";
    // An online voice fails without a connection, so the next best one is tried.
    for (const v of voices.length ? voices.slice(0, 3) : [null]) {
      r = await this.utter(text, v, locale, o.rate);
      if (r !== "failed" || id !== this.run) return r;
    }
    this.langs.silent(lang);
    return r;
  }
  private utter(text: string, voice: SpeechSynthesisVoice | null, locale: string, rate: number): Promise<Spoken> {
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      // A voice given a language that is not its own reads with the wrong sounds.
      u.lang = voice?.lang.replace("_", "-") || locale;
      u.rate = rate * 0.95;
      this.current = u;
      const done = (r: Spoken) => { clearTimeout(limit); clearTimeout(begun); if (this.current === u) this.current = null; resolve(r); };
      // Some browsers never fire "end", and some never start. The assistant must not wait forever for either.
      const limit = setTimeout(() => done("done"), 8000 + (text.length * 170) / rate);
      const begun = setTimeout(() => { if (this.paused) return; speechSynthesis.cancel(); done(navigator.userActivation?.hasBeenActive === false ? "blocked" : "failed"); }, 5000);
      u.onstart = () => clearTimeout(begun);
      u.onend = () => done("done");
      u.onerror = (e) => done(e?.error === "not-allowed" ? "blocked" : e?.error === "canceled" || e?.error === "interrupted" ? "stopped" : "failed");
      speechSynthesis.speak(u);
    });
  }
  private async viaServer(text: string, lang: LanguageCode, o: SpeakOptions): Promise<Spoken> {
    const run = this.run;
    const r = await fetch("/api/voice/synthesize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, language: lang, gender: o.gender }), signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error("synthesis failed");
    const url = URL.createObjectURL(await r.blob());
    if (run !== this.run) { URL.revokeObjectURL(url); return "stopped"; }
    const a = new Audio(url);
    a.playbackRate = o.rate;
    this.audio = a;
    return new Promise((resolve, reject) => {
      const done = (s: Spoken) => { URL.revokeObjectURL(url); if (this.audio === a) this.audio = null; resolve(s); };
      a.onended = () => done("done");
      a.addEventListener("busx-stop", () => done("stopped"));
      a.onerror = () => { URL.revokeObjectURL(url); reject(new Error("playback failed")); };
      a.play().catch((e: DOMException) => (e.name === "NotAllowedError" ? done("blocked") : reject(e)));
    });
  }
}
