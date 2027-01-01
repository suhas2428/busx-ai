import names from "./clips.json" with { type: "json" };

type Gender = "male" | "female";
const BOTH = new Set<string>(names.both), FEMALE = new Set<string>(names.female);
/** A short name for a sentence. The same words always give the same file, and changed words give a new one. How it ends matters only for a question. */
export function clipName(sentence: string): string {
  const text = sentence.replace(/[.,:;\s]+$/, "");
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, "0").slice(-8);
}
/** Tamil recorded in advance by `npm run voice:clips`: fixed sentences by both speakers, and the timetable by the woman, whose voice is the usual one. */
export const hasClip = (text: string, gender: Gender = "female") => { const n = clipName(text); return BOTH.has(n) || (gender === "female" && FEMALE.has(n)); };

/**
 * A sentence in parts that end where a speaker would breathe. Parts that are recorded play at once. The others are
 * kept short, so the first can be heard while the next is being made.
 */
export function breaths(sentence: string, gender: Gender): string[] {
  if (hasClip(sentence, gender)) return [sentence];
  const words = sentence.split(/(?<=[,:.!?])\s+/), out: string[] = [];
  let open = false;
  for (let i = 0; i < words.length; ) {
    let to = words.length;
    while (to > i && !hasClip(words.slice(i, to).join(" "), gender)) to--;
    const known = to > i, part = words.slice(i, known ? to : i + 1).join(" ");
    if (!known && open && (out[out.length - 1].length < 14 || part.length < 8)) out[out.length - 1] += ` ${part}`; else out.push(part);
    open = !known; i = known ? to : i + 1;
  }
  return out;
}
