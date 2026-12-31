export type Phase = "idle" | "allow" | "greeting" | "listening" | "processing" | "speaking" | "confirm" | "error" | "done";

/** What each state is called on screen and by a screen reader. */
export const PHASE_LABEL: Record<Phase, string> = {
  idle: "Tap anywhere to talk", allow: "Choose Allow, so that I can hear you", greeting: "Saying hello", listening: "Listening", processing: "Working on it",
  speaking: "Speaking. Tap anywhere to answer now", confirm: "Waiting for your yes or no", error: "Something needs attention", done: "Booking complete",
};

/** Short tones and vibration mark each change, for people who are not looking at the screen. */
export class VoiceFeedbackManager {
  private ctx: AudioContext | null = null;
  private tone(notes: number[], len = 0.09) {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") void this.ctx.resume();
      const t = this.ctx.currentTime;
      notes.forEach((f, i) => {
        const o = this.ctx!.createOscillator(), g = this.ctx!.createGain(), at = t + i * len;
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.07, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g).connect(this.ctx!.destination);
        o.start(at); o.stop(at + len);
      });
    } catch { /* sound is a bonus, never a requirement */ }
  }
  private buzz(p: number | number[]) { try { navigator.vibrate?.(p); } catch { /* not on this device */ } }
  listening() { this.tone([523, 784]); this.buzz(30); }
  /** Repeats softly while the passenger waits, so silence never means "broken". */
  thinking() { this.tone([392], 0.06); }
  heard() { this.tone([784, 523]); }
  error() { this.tone([311, 233], 0.13); this.buzz([40, 60, 40]); }
  success() { this.tone([523, 659, 784, 1047], 0.11); this.buzz([30, 40, 80]); }
}
