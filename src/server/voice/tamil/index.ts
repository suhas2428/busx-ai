import { availableParallelism } from "node:os";
import { join } from "node:path";
import type { InferenceSession } from "onnxruntime-node";
import { log } from "@/lib/logger";
import type { SpeechProvider } from "../index";
import { inTamil } from "./text";

/**
 * A real Tamil voice that runs inside this server, so it is free and no words leave it. The model is Indic-TTS by
 * AI4Bharat at IIT Madras, taught from studio recordings of Tamil speakers. See models/tamil-voice/README.md.
 */
const DIR = join(process.cwd(), "models/tamil-voice");
const RATE = 22_050;
/** Every character the model knows, in the order it learned them. */
const VOCAB = ["<PAD>", ..."!¡'(),-.:;¿?  ,.0ஃஅஆஇஈஉஊஎஏஐஒஓஔகஙசஜஞடணதநனபமயரறலளழவஷஸஹாிீுூெேைொோௌ்ௗ"];
const ID = new Map(VOCAB.map((c, i) => [c, i]));

interface Model { ort: typeof import("onnxruntime-node"); words: InferenceSession; sound: InferenceSession }
let model: Promise<Model> | null = null;
const load = () => (model ??= (async () => {
  const began = Date.now(), ort = await import("onnxruntime-node"), cpus = Math.min(4, availableParallelism());
  // Threads that wait by spinning take the processor from the one that works, which on a small server makes everything slower.
  const o: InferenceSession.SessionOptions = { intraOpNumThreads: cpus, interOpNumThreads: 1, extra: { session: { intra_op: { allow_spinning: "0" }, set_denormal_as_zero: "1" } } };
  const [words, sound] = await Promise.all([ort.InferenceSession.create(join(DIR, "words.onnx"), o), ort.InferenceSession.create(join(DIR, "sound.onnx"), o)]);
  log.info("voice.tamil_ready", { ms: Date.now() - began, cpus });
  return { ort, words, sound };
})().catch((e) => { model = null; throw e; }));

/** One sentence at a time. Two at once would only make both of them late. */
let turn: Promise<unknown> = Promise.resolve();
const queued = <T>(job: () => Promise<T>): Promise<T> => { const mine = turn.then(job, job); turn = mine.catch(() => undefined); return mine; };

export async function sayTamil(text: string, gender: "male" | "female"): Promise<Float32Array> {
  const ids = [...inTamil(text)].map((c) => ID.get(c)).filter((i) => i !== undefined);
  if (!ids.length) return new Float32Array(RATE / 10);
  const { ort, words, sound } = await load();
  return queued(async () => {
    const r = await words.run({ ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]), speaker: new ort.Tensor("int64", BigInt64Array.of(gender === "male" ? 1n : 0n), [1]) });
    // The first model says how long each letter lasts. Its output is stretched to match before it becomes sound.
    const hidden = r.hidden.data as Float32Array, width = r.hidden.dims[1], lasts = [...(r.durations.data as Float32Array)].map((d) => Math.max(1, Math.round(d)));
    const total = lasts.reduce((a, b) => a + b, 0), long = new Float32Array(width * total);
    for (let c = 0; c < width; c++) for (let i = 0, at = c * total; i < ids.length; at += lasts[i++]) long.fill(hidden[c * ids.length + i], at, at + lasts[i]);
    return (await sound.run({ hidden: new ort.Tensor("float32", long, [1, width, total]) })).wav.data as Float32Array;
  });
}

/** Even, full loudness, so every sentence is as easy to hear on a phone as the last. */
export function toWav(sound: Float32Array): Buffer {
  let peak = 0, sum = 0;
  for (const x of sound) { peak = Math.max(peak, Math.abs(x)); sum += x * x; }
  const gain = peak ? Math.min(0.16 / Math.sqrt(sum / sound.length), 1.6 / peak) : 1, b = Buffer.alloc(44 + sound.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + sound.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(sound.length * 2, 40);
  // Peaks are rounded off rather than cut, which would crackle.
  for (let i = 0; i < sound.length; i++) { const x = sound[i] * gain, a = Math.abs(x); b.writeInt16LE(Math.round(32_000 * Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3))), 44 + i * 2); }
  return b;
}

export const tamil: SpeechProvider = {
  name: "Indic-TTS by AI4Bharat, IIT Madras",
  async supports(task, lang) { return task === "tts" && lang === "ta"; },
  async transcribe() { return []; },
  async synthesize(text, _lang, gender) { return { audioBase64: toWav(await sayTamil(text, gender)).toString("base64"), mime: "audio/wav" }; },
};
