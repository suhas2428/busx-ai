import type { LanguageCode } from "@/domain/languages";

/** Bus words as each language writes them. A Tamil or Hindi voice reads its own script far better than "AC sleeper". */
const LOAN: Partial<Record<LanguageCode, { ac: string; non: string; semi: string; sleeper: string; seater: string }>> = {
  hi: { ac: "एसी", non: "नॉन", semi: "सेमी", sleeper: "स्लीपर", seater: "सीटर" },
  mr: { ac: "एसी", non: "नॉन", semi: "सेमी", sleeper: "स्लीपर", seater: "सीटर" },
  ta: { ac: "ஏசி", non: "நான்", semi: "செமி", sleeper: "ஸ்லீப்பர்", seater: "சீட்டர்" },
  te: { ac: "ఏసీ", non: "నాన్", semi: "సెమీ", sleeper: "స్లీపర్", seater: "సీటర్" },
  kn: { ac: "ಎಸಿ", non: "ನಾನ್", semi: "ಸೆಮಿ", sleeper: "ಸ್ಲೀಪರ್", seater: "ಸೀಟರ್" },
  ml: { ac: "എസി", non: "നോൺ", semi: "സെമി", sleeper: "സ്ലീപ്പർ", seater: "സീറ്റർ" },
  bn: { ac: "এসি", non: "নন", semi: "সেমি", sleeper: "স্লিপার", seater: "সিটার" },
  gu: { ac: "એસી", non: "નોન", semi: "સેમી", sleeper: "સ્લીપર", seater: "સીટર" },
  pa: { ac: "ਏਸੀ", non: "ਨਾਨ", semi: "ਸੈਮੀ", sleeper: "ਸਲੀਪਰ", seater: "ਸੀਟਰ" },
};

/** Rewrites text the way a person would say it. Only the voice uses this: the screen keeps the original. */
export function speakable(text: string, lang: LanguageCode): string {
  let t = text.replace(/[“”"*_]/g, "").replace(/\u00a0|\u202f/g, " ")
    // "10:00 PM" is "10 PM", and "9:05" keeps its zero.
    .replace(/\b(\d{1,2}):00(?=\s*[AP]M\b)/gi, "$1").replace(/\b(\d{1,2}):0(\d)(?=\s*[AP]M\b)/gi, "$1 oh $2").replace(/\b(\d{1,2}):(\d{2})(?=\s*[AP]M\b)/gi, "$1 $2")
    .replace(/\s*([AP])M\b/g, " $1 M")
    // Commas inside numbers make some voices stop halfway.
    .replace(/(\d),(?=\d{2,3}\b)/g, "$1").replace(/(?:₹|\bRs\.?)\s*(\d+)/g, lang === "en" ? "$1 rupees" : "$1")
    // Letters and digits printed together on a seat are said apart.
    .replace(/\b([LU])(\d{1,2})\b/g, "$1 $2").replace(/\b(\d{1,2})([A-D])\b/g, "$1 $2")
    .replace(/\b(\d+) hrs?\b/g, (_, n) => `${n} hour${n === "1" ? "" : "s"}`).replace(/\b(\d+) mins?\b/g, (_, n) => `${n} minute${n === "1" ? "" : "s"}`)
    // Ten single digits run together unless there is a breath in the middle.
    .replace(/\b(\d(?: \d){4}) (\d(?: \d){4})\b/g, "$1, $2");
  const w = LOAN[lang];
  if (w) t = t.replace(/\bNon-AC\b/gi, `${w.non} ${w.ac}`).replace(/\bAC\b/g, w.ac).replace(/\bsemi-sleeper\b/gi, `${w.semi} ${w.sleeper}`).replace(/\bsleeper\b/gi, w.sleeper).replace(/\bseater\b/gi, w.seater);
  if (lang !== "en") t = t.replace(/ oh (\d)/g, " 0 $1");
  return t.replace(/\bBUSX AI\b/g, "Bus X, A I").replace(/\bNon-AC\b/gi, "non A C").replace(/\bAC\b/g, "A C").replace(/\bPNR\b/g, "P N R").replace(/\bID\b/g, "I D").replace(/\s+/g, " ").trim();
}

export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?।۔])\s+/).reduce<string[]>((out, s) => {
    // Very short pieces, such as "1.", are joined to what follows.
    if (out.length && out[out.length - 1].length < 12) out[out.length - 1] += ` ${s}`; else if (s.trim()) out.push(s.trim());
    return out;
  }, []);
}
/** A long sentence in parts that end at a comma, where a speaker would breathe. The first can be heard while the next is being made. */
export function breaths(sentence: string): string[] {
  if (sentence.length < 32) return [sentence];
  return sentence.split(/(?<=[,:])\s+/).reduce<string[]>((out, s) => { if (out.length && (out[out.length - 1].length < 14 || s.length < 8)) out[out.length - 1] += ` ${s}`; else out.push(s); return out; }, []);
}
/** The question at the end of a reply, for asking again without repeating everything. */
export function lastQuestion(text: string): string {
  const s = sentences(text), i = s.findLastIndex((x) => /[?？]/.test(x));
  return s.slice(i >= 0 && i >= s.length - 3 ? i : -1).join(" ");
}

/** Browsers do not label voices by gender, so well-known names are matched. */
const MALE = /\b(male|ravi|prabhat|rishi|hemant|madhur|valluvar|mohan|gagan|midhun|bashkar|manohar|niranjan|daniel|david|mark|george|en-in-x-(?:end|ene))\b/i;
const FEMALE = /\b(female|heera|neerja|kalpana|swara|lekha|veena|pallavi|shruti|sapna|sobhana|tanishaa|aarohi|dhwani|vani|samantha|zira|susan|en-in-x-(?:ena|enc))\b/i;
const CLEAR = /natural|neural|online|premium|enhanced|wavenet|google|siri|network/i;
const POOR = /e-?speak|compact|eloquence|\b(?:albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|organ|ralph|superstar|trinoids|whisper|wobble|zarvox|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy)\b/i;
type Voice = Pick<SpeechSynthesisVoice, "name" | "lang" | "localService">;
const tag = (l: string) => l.toLowerCase().replace("_", "-");

/** Clearest voice first. The right accent matters most: an American voice mangles Indian place names. */
export function rankVoices<T extends Voice>(voices: T[], locale: string, gender: "male" | "female", chosen = ""): T[] {
  const want = gender === "male" ? MALE : FEMALE, other = gender === "male" ? FEMALE : MALE;
  const score = (v: T) =>
    (chosen && v.name === chosen ? 1000 : 0) + (tag(v.lang) === tag(locale) ? 100 : tag(v.lang).startsWith("en-gb") ? 20 : 0) + (CLEAR.test(v.name) ? 30 : 0) - (POOR.test(v.name) ? 150 : 0) + (want.test(v.name) ? 12 : other.test(v.name) ? -12 : 0);
  return voices.map((v, i) => ({ v, i, s: score(v) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.v);
}
