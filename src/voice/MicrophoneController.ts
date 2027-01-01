export type MicError = "denied" | "missing" | "busy" | "unsupported";

/** Opens the microphone only when asked, reports loudness, and records WAV for the server recogniser. */
export class MicrophoneController {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private node: AudioNode | null = null;
  private data = new Uint8Array(0);

  static supported() { return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia); }
  static async permission(): Promise<PermissionState | "unknown"> {
    try { return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state; } catch { return "unknown"; }
  }

  /** Lets the browser ask its own question, if it has to. The microphone stays open until `close`, but nothing is recorded. */
  async ask(): Promise<MicError | null> {
    try { await this.grab(); return null; } catch (e) { return (e as { mic?: MicError }).mic ?? "busy"; }
  }
  static async ask() { const m = new MicrophoneController(), r = await m.ask(); m.close(); return r; }

  private async grab() {
    if (this.stream) return;
    if (!MicrophoneController.supported()) throw Object.assign(new Error("No microphone support"), { mic: "unsupported" as MicError });
    try {
      // The browser's own noise and echo filters make a real difference in a bus stand.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      const n = (e as DOMException).name;
      throw Object.assign(new Error(n), { mic: (n === "NotAllowedError" || n === "SecurityError" ? "denied" : n === "NotFoundError" ? "missing" : "busy") as MicError });
    }
  }
  async open() {
    await this.grab();
    if (this.ctx) return;
    this.ctx = new AudioContext();
    // Before the first touch some browsers leave this waiting for ever.
    if (this.ctx.state === "suspended") await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 1000))]);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.data = new Uint8Array(this.analyser.fftSize);
    this.ctx.createMediaStreamSource(this.stream!).connect(this.analyser);
  }

  /** Loudness from 0 to 1. */
  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this.data);
    let sum = 0;
    for (const v of this.data) sum += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / this.data.length) * 5);
  }

  /** Records until the speaker stops. Speech is judged against this room's own background noise. */
  async recordUtterance(signal: AbortSignal, onSpeech: () => void, limits = { waitMs: 9000, silenceMs: 1300, maxMs: 30_000 }): Promise<string | null> {
    await this.open();
    const ctx = this.ctx!;
    await ctx.audioWorklet.addModule("/pcm-worklet.js");
    const tap = new AudioWorkletNode(ctx, "pcm");
    this.analyser!.connect(tap);
    this.node = tap;
    const chunks: Float32Array[] = [];
    const gate = new SpeechGate();
    let spoke = false, last = performance.now(), dead: ReturnType<typeof setTimeout> | undefined;
    const start = last;
    try {
      return await new Promise<string | null>((resolve) => {
        const end = (keep: boolean) => resolve(keep ? toWav(clearer(chunks, ctx.sampleRate), ctx.sampleRate) : null);
        // No sound data at all means the microphone never started.
        dead = setTimeout(() => { if (!chunks.length) end(false); }, limits.waitMs + 1000);
        signal.addEventListener("abort", () => end(false), { once: true });
        tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          const now = performance.now();
          let s = 0;
          for (const x of data) s += x * x;
          const rms = Math.sqrt(s / data.length);
          if (gate.hears(rms)) { if (!spoke) onSpeech(); spoke = true; last = now; }
          chunks.push(data);
          // Keep a short lead-in so the first sound is not cut off.
          if (!spoke) while (chunks.length > (ctx.sampleRate * 0.8) / data.length) chunks.shift();
          if (!spoke && now - start > limits.waitMs) end(false);
          else if (spoke && (now - last > limits.silenceMs || now - start > limits.maxMs)) end(true);
        };
      });
    } finally { clearTimeout(dead); this.analyser?.disconnect(); tap.port.onmessage = null; this.node = null; }
  }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node?.disconnect();
    void this.ctx?.close().catch(() => undefined);
    this.stream = null; this.ctx = null; this.analyser = null; this.node = null;
  }
}

/** Takes out the low rumble of an engine, and makes a soft or distant voice as loud as a near one, so the listener gets every word. */
export function clearer(chunks: Float32Array[], rate: number): Float32Array[] {
  const k = Math.exp((-2 * Math.PI * 90) / rate);
  let before = 0, out = 0, peak = 0;
  const clean = chunks.map((c) => c.map((x) => { out = k * (out + x - before); before = x; peak = Math.max(peak, Math.abs(out)); return out; }));
  const gain = peak > 0 ? Math.min(12, 0.85 / peak) : 1;
  return clean.map((c) => c.map((x) => x * gain));
}

/** Tells a voice from the room. A bus engine is loud but steady, so the quietest moment of the last two seconds is taken as the room. */
export class SpeechGate {
  private recent: number[] = [];
  private loud = 0;
  private talking = false;
  hears(rms: number): boolean {
    this.recent.push(rms);
    if (this.recent.length > 48) this.recent.shift();
    // A click or a bump is over in one block. Speech is not.
    // Once someone is talking, softer sounds count too: Tamil words often end in a whisper.
    const room = Math.min(...this.recent);
    this.loud = rms > (this.talking ? Math.max(0.004, room * 1.8) : Math.max(0.006, room * 2.5)) ? this.loud + 1 : 0;
    return (this.talking ||= this.loud >= 2) && this.loud >= 1;
  }
}

/** 16 kHz mono 16-bit WAV as base64, the format speech services expect. */
export function toWav(chunks: Float32Array[], rate: number): string {
  const total = chunks.reduce((n, c) => n + c.length, 0), all = new Float32Array(total);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  const step = rate / 16000, n = Math.floor(total / step), buf = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) buf.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); buf.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt "); buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true);
  buf.setUint32(24, 16000, true); buf.setUint32(28, 32000, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true); text(36, "data"); buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    // Averaging each step avoids the harsh aliasing of simply skipping samples.
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (let j = a; j < b; j++) s += all[j] ?? 0;
    buf.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true);
  }
  const bytes = new Uint8Array(buf.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
