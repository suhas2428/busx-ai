/** Passes raw microphone samples to the page in blocks of 2048. */
class Pcm extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process([input]) {
    const ch = input[0];
    if (ch) for (const x of ch) { this.buf[this.n++] = x; if (this.n === 2048) { this.port.postMessage(this.buf.slice()); this.n = 0; } }
    return true;
  }
}
registerProcessor("pcm", Pcm);
