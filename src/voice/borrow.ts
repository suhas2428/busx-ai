import type { LanguageCode } from "@/domain/languages";

/** Scripts whose Unicode blocks line up letter for letter with Devanagari. */
const BLOCK: Partial<Record<LanguageCode, number>> = { bn: 0x0980, as: 0x0980, pa: 0x0a00, gu: 0x0a80, or: 0x0b00, ta: 0x0b80, te: 0x0c00, kn: 0x0c80, ml: 0x0d00 };
const SAME = new Set<LanguageCode>(["mr", "ne", "kok", "mai", "doi", "sa", "brx"]);
export const canBorrow = (lang: LanguageCode) => lang in BLOCK || SAME.has(lang);

/** Malayalam letters for a bare consonant have no twin in Devanagari. */
const CHILLU: Record<string, string> = { "ൺ": "ണ്", "ൻ": "ന്", "ർ": "ര്", "ൽ": "ല്", "ൾ": "ള്", "ൿ": "ക്" };
/** Letters Hindi voices skip or misread, and what they do read. */
const PLAIN: [RegExp, string][] = [[/ऎ/g, "ए"], [/ऒ/g, "ओ"], [/ॆ/g, "े"], [/ॊ/g, "ो"], [/ऩ|ऩ/g, "न"], [/ऱ्ऱ|ऱ्ऱ/g, "ट्र"], [/ऱ|ऱ/g, "र"], [/ऴ|ऴ/g, "ळ"], [/ॗ|ॕ|ॖ/g, ""]];
/** Tamil writes one letter for two sounds: hard at the start of a word or doubled, soft between vowels or after a nasal. */
const SOFT: Record<string, string> = { "क": "ग", "ट": "ड", "त": "द", "प": "ब" };

/**
 * Many computers have a Hindi voice but none for Tamil, Telugu or Kannada. Written in Hindi letters, the very same
 * words can still be spoken, with an accent. The passenger then hears what the screen shows.
 */
export function inDevanagari(text: string, lang: LanguageCode): string {
  const from = BLOCK[lang];
  if (!from) return text;
  let t = text.normalize("NFC").replace(/[\u200b-\u200d]/g, "").replace(/[ൺൻർൽൾൿ]/g, (c) => CHILLU[c]).replace(/ৎ/g, "ত্").replace(/ੱ/g, "").replace(/ੰ/g, "ਂ");
  t = [...t].map((c) => { const at = c.codePointAt(0)! - from; return at >= 0 && at < 0x80 && at !== 0x64 && at !== 0x65 ? String.fromCodePoint(0x0900 + at) : c; }).join("");
  if (lang === "ta") {
    t = t.replace(/(ङ्|ण्|न्|म्)([कटतप])(?!्)/g, (_, n, c) => n + SOFT[c]).replace(/ञ्च/g, "ञ्ज")
      .replace(/(?<=[\u0905-\u0914\u0915-\u0939\u093e-\u094c])([कटतप])(?!्)/g, (c) => SOFT[c]).replace(/(?<=^|[^\u0900-\u097f])च(?!्)/g, "स");
  }
  for (const [re, to] of PLAIN) t = t.replace(re, to);
  return t.normalize("NFC");
}
