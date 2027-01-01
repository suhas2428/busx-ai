import { language, type LanguageCode } from "@/domain/languages";
import { inDevanagari } from "./borrow";
import { breaths, clipName, hasClip } from "./clips";
import type { LanguageService } from "./LanguageService";
import { toWav } from "./MicrophoneController";
import { rankVoices, sentences, speakable } from "./speakable";

export interface SpeakOptions { rate: number; gender: "male" | "female"; voice?: string; /** Called when the first sound is about to be heard. */ started?(): void }
/** "blocked" means the browser wants a tap or a key press before any page may make sound. */
export type Spoken = "done" | "stopped" | "blocked" | "failed";

/** Speaks one sentence at a time, so it can be paused, stopped and restarted cleanly. */
export class SpeechSynthesisService {
  private run = 0;
  /** One player for everything: once a touch has unlocked it, iPhones let it play again without another. */
  private player: HTMLAudioElement | null = null;
  private ending: ((s: Spoken) => void) | null = null;
  /** Sound already fetched on this page. Repeating a question then has no wait. */
  private fetched = new Map<string, Promise<Blob>>();
  /** Chrome forgets an utterance that nothing points to, and then never says it has ended. */
  private current: SpeechSynthesisUtterance | null = null;
  private stopped = 0;
  private primed = false;
  paused = false;
  constructor(private langs: LanguageService) {}

  available(lang: LanguageCode) { return this.langs.speak(lang) !== null; }

  /** Call inside a touch or key press. It plays a moment of silence, which lets later replies start by themselves. */
  prime() {
    if (this.primed) return;
    this.primed = true;
    if (this.ending) return;
    const url = URL.createObjectURL(bytes(toWav([new Float32Array(800)], 16_000)));
    const p = (this.player ??= new Audio());
    p.src = url;
    p.play().catch(() => undefined).finally(() => URL.revokeObjectURL(url));
  }

  async speak(text: string, lang: LanguageCode, o: SpeakOptions): Promise<Spoken> {
    this.stop();
    const id = ++this.run;
    let engine = this.langs.speak(lang), begun = false;
    const parts = sentences(speakable(text, lang)).flatMap((s) => (lang === "ta" && engine === "server" ? breaths(s, o.gender) : [s]));
    const start = () => { if (!begun && id === this.run) { begun = true; o.started?.(); } };
    for (let i = 0; i < parts.length; i++) {
      let r: Spoken = "failed";
      const ready = lang === "ta" && hasClip(parts[i], o.gender);
      if (ready || engine === "server") {
        try {
          // A sentence recorded in advance starts at once. Meanwhile the voice on the server wakes up for the ones that are not.
          if (ready && engine === "server") this.wake(lang, o);
          const blob = await this.fetch(parts[i], lang, o);
          if (id !== this.run) return "stopped";
          // The next ones are fetched while this one is heard, so there is no gap between them.
          for (const next of parts.slice(i + 1, i + 3)) if (engine === "server" || (lang === "ta" && hasClip(next, o.gender))) void this.fetch(next, lang, o).catch(() => undefined);
          start();
          r = await this.play(blob, parts[i], o.rate);
        } catch {
          if (id !== this.run) return "stopped";
          // The device's own voice says the rest, rather than leaving the passenger in silence.
          if (!ready) this.langs.failed("speak");
          engine = this.langs.speak(lang);
        }
      }
      if (r === "failed" && engine === "server" && ready) engine = this.langs.device(lang);
      if (r === "failed" && engine && engine !== "server") { start(); r = await this.viaBrowser(parts[i], lang, o, engine === "borrowed"); }
      // A language whose own voice turned out not to work may still have a neighbour's.
      if (r === "failed" && id === this.run && engine === "browser" && this.langs.speak(lang) === "borrowed") { engine = "borrowed"; r = await this.viaBrowser(parts[i], lang, o, true); }
      if (id !== this.run) return "stopped";
      if (r !== "done") return r;
    }
    return "done";
  }
  stop() {
    this.run++;
    this.paused = false;
    this.player?.pause();
    this.ending?.("stopped");
    if (typeof speechSynthesis === "undefined") return;
    if (this.current || speechSynthesis.speaking) this.stopped = performance.now();
    this.current = null;
    speechSynthesis.cancel();
  }
  pause() { this.paused = true; if (this.ending) this.player?.pause(); else speechSynthesis.pause(); }
  resume() { this.paused = false; if (this.ending) void this.player?.play(); else speechSynthesis.resume(); }

  private async viaBrowser(text: string, lang: LanguageCode, o: SpeakOptions, borrowed: boolean): Promise<Spoken> {
    if (typeof speechSynthesis === "undefined") return "failed";
    const as = borrowed ? "hi" : lang, words = borrowed ? inDevanagari(text, lang) : text;
    const id = this.run, locale = language(as).locale, voices = rankVoices(this.langs.voices(as), locale, o.gender, o.voice);
    // Chrome drops words spoken straight after a cancel. Otherwise there is no wait, because Safari needs this call inside the tap itself.
    const since = performance.now() - this.stopped;
    if (this.stopped && since < 120) { await new Promise((r) => setTimeout(r, 120 - since)); if (id !== this.run) return "stopped"; }
    let r: Spoken = "failed";
    // An online voice fails without a connection, so the next best one is tried.
    for (const v of voices.length ? voices.slice(0, 3) : [null]) {
      r = await this.utter(words, v, locale, o.rate);
      if (r !== "failed" || id !== this.run) return r;
    }
    this.langs.silent(as);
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

  private awake = false;
  /** The first sentence after a quiet spell waits for the voice to load. One word, never heard, gets that over with early. */
  private wake(lang: LanguageCode, o: SpeakOptions) { if (!this.awake) { this.awake = true; void this.fetch("சரி.", lang, o).catch(() => { this.awake = false; }); } }
  private fetch(text: string, lang: LanguageCode, o: SpeakOptions): Promise<Blob> {
    const key = `${lang}:${o.gender}:${text}`, hit = this.fetched.get(key);
    if (hit) return hit;
    const p = (async () => {
      const clip = lang === "ta" && hasClip(text, o.gender) ? await fetch(`/voice/ta/${clipName(text)}-${o.gender[0]}.mp3`, { signal: AbortSignal.timeout(6_000) }).catch(() => null) : null;
      if (clip?.ok) return clip.blob();
      const r = await fetch("/api/voice/synthesize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, language: lang, gender: o.gender }), signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error("synthesis failed");
      return r.blob();
    })();
    if (this.fetched.size > 60) this.fetched.delete(this.fetched.keys().next().value!);
    this.fetched.set(key, p);
    p.catch(() => this.fetched.delete(key));
    return p;
  }
  private play(sound: Blob, text: string, rate: number): Promise<Spoken> {
    const a = (this.player ??= new Audio()), url = URL.createObjectURL(sound);
    return new Promise((resolve, reject) => {
      // A player that stands still would leave the conversation waiting for ever.
      let at = -1;
      const watch = setInterval(() => { if (this.paused) return; if (a.currentTime === at) { a.pause(); if (at > 0) done("done"); else { close(); reject(new Error("playback stalled")); } } at = a.currentTime; }, 6000 + text.length * 5);
      const close = () => { clearInterval(watch); URL.revokeObjectURL(url); a.onended = a.onerror = null; this.ending = null; };
      const done = (s: Spoken) => { close(); resolve(s); };
      this.ending = done;
      a.onended = () => done("done");
      a.onerror = () => { close(); reject(new Error("playback failed")); };
      a.src = url;
      a.playbackRate = rate;
      a.play().catch((e: DOMException) => { if (this.ending !== done) return; if (e.name === "NotAllowedError") done("blocked"); else { close(); reject(e); } });
    });
  }
}
const bytes = (base64: string) => new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "audio/wav" });
