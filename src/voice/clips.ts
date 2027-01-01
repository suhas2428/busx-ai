import names from "./clips.json" with { type: "json" };

const HAVE = new Set<string>(names);
/** A short name for a sentence. The same words always give the same file, and changed words give a new one. */
export function clipName(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** Tamil sentences recorded in advance by `npm run voice:clips`. */
export const hasClip = (text: string) => HAVE.has(clipName(text));
