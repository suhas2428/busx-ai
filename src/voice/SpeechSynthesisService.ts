import { language, type LanguageCode } from "@/domain/languages";
import type { LanguageService } from "./LanguageService";

export interface SpeakOptions { rate: number; gender: "male" | "female" }

/** Browsers do not label voices by gender, so well-known names are matched and anything else is left to chance. */
const MALE = /\b(male|ravi|prabhat|rishi|hemant|madhur|valluvar|mohan|gagan|midhun|bashkar|manohar|niranjan|daniel|david|mark|george)\b/i;
const FEMALE = /\b(female|heera|neerja|kalpana|swara|lekha|veena|pallavi|shruti|sapna|sobhana|tanishaa|aarohi|dhwani|vani|samantha|zira|susan|google)\b/i;

/** Speaks one sentence at a time, so it can be paused, stopped and restarted cleanly. */
export class SpeechSynthesisService {
  private run = 0;
  private audio: HTMLAudioElement | null = null;
  paused = false;
  constructor(private langs: LanguageService) {}

  available(lang: LanguageCode) { return this.langs.speak(lang) !== null; }

  /** Resolves true when everything was said, false when interrupted. */
  async speak(text: string, lang: LanguageCode, o: SpeakOptions): Promise<boolean> {
    this.stop();
    const id = ++this.run;
    const engine = this.langs.speak(lang);
    if (!engine) return false;
    for (const s of sentences(text)) {
      if (id !== this.run) return false;
      const ok = await (engine === "server" ? this.viaServer(s, lang, o).catch(() => this.viaBrowser(s, lang, o)) : this.viaBrowser(s, lang, o));
      if (!ok || id !== this.run) return false;
    }
    return true;
  }
  stop() {
    this.run++;
    this.paused = false;
    this.audio?.pause();
    this.audio?.dispatchEvent(new Event("busx-stop"));
    this.audio = null;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
  pause() { this.paused = true; if (this.audio) this.audio.pause(); else speechSynthesis.pause(); }
  resume() { this.paused = false; if (this.audio) void this.audio.play(); else speechSynthesis.resume(); }

  private viaBrowser(text: string, lang: LanguageCode, o: SpeakOptions): Promise<boolean> {
    const voices = this.langs.voices(lang);
    if (!voices.length) return Promise.resolve(false);
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      const want = o.gender === "male" ? MALE : FEMALE, other = o.gender === "male" ? FEMALE : MALE;
      u.voice = voices.find((v) => want.test(v.name)) ?? voices.find((v) => !other.test(v.name)) ?? voices[0];
      u.lang = language(lang).locale;
      u.rate = o.rate;
      // Some browsers never fire "end". The assistant must not wait forever.
      const limit = setTimeout(() => done(true), 6000 + (text.length * 160) / o.rate);
      const done = (ok: boolean) => { clearTimeout(limit); resolve(ok); };
      u.onend = () => done(true);
      u.onerror = () => done(false);
      speechSynthesis.speak(u);
    });
  }
  private async viaServer(text: string, lang: LanguageCode, o: SpeakOptions): Promise<boolean> {
    const run = this.run;
    const r = await fetch("/api/voice/synthesize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, language: lang, gender: o.gender }), signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error("synthesis failed");
    const url = URL.createObjectURL(await r.blob());
    if (run !== this.run) { URL.revokeObjectURL(url); return false; }
    const a = new Audio(url);
    a.playbackRate = o.rate;
    this.audio = a;
    return new Promise((resolve, reject) => {
      const done = (ok: boolean) => { URL.revokeObjectURL(url); if (this.audio === a) this.audio = null; resolve(ok); };
      a.onended = () => done(true);
      a.addEventListener("busx-stop", () => done(false));
      a.onerror = () => { URL.revokeObjectURL(url); reject(new Error("playback failed")); };
      a.play().catch(reject);
    });
  }
}

export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?।۔])\s+/).reduce<string[]>((out, s) => {
    // Very short pieces, such as "1.", are joined to what follows.
    if (out.length && out[out.length - 1].length < 12) out[out.length - 1] += ` ${s}`; else if (s.trim()) out.push(s.trim());
    return out;
  }, []);
}
