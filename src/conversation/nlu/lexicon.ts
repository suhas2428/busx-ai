import { language, type LanguageCode } from "@/domain/languages";
import { PHRASES } from "../phrases";

/** Words beyond the ones already on the assistant's own buttons. Numbers run 0 to 10. */
const EXTRA: Partial<Record<LanguageCode, { pay: string; yes: string; no: string; from: string; to: string; cancel: string; tomorrow?: string; dayAfter?: string; any?: string; nums: string; first: string }>> = {
  hi: { pay: "भुगतान पेमेंट", yes: "हां जी सही ठीक ओके बिल्कुल", no: "नही ना मत गलत", from: "से", to: "तक", cancel: "रद्द कैंसल", nums: "शून्य एक दो तीन चार पांच छह सात आठ नौ दस", first: "पहली पहला दूसरी तीसरी" },
  ta: { pay: "செலுத்து பேமெண்ட்", yes: "ஆமா ஆமாம் சரி ஓகே", no: "வேண்டாம் தவறு", from: "இருந்து லிருந்து", to: "க்கு", cancel: "ரத்து", any: "எந்த எதுவும்", nums: "பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து", first: "முதல் முதலாவது இரண்டாவது மூன்றாவது" },
  te: { pay: "చెల్లించు పేమెంట్", yes: "సరే ఔను ఓకే సరైనదే", no: "కాదు లేదు", from: "నుండి నుంచి", to: "కి కు", cancel: "రద్దు", any: "ఏ ఏదైనా", nums: "సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది", first: "మొదటి మొదటిది రెండవ మూడవ" },
  kn: { pay: "ಪಾವತಿ ಪಾವತಿಸಿ ಪೇಮೆಂಟ್", yes: "ಸರಿ ಹೂಂ ಓಕೆ", no: "ಇಲ್ಲ ಅಲ್ಲ ತಪ್ಪು", from: "ಇಂದ ಯಿಂದ ದಿಂದ", to: "ಗೆ ಕ್ಕೆ", cancel: "ರದ್ದು", any: "ಯಾವುದೇ ಯಾವುದಾದರೂ", nums: "ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು", first: "ಮೊದಲ ಮೊದಲನೇ ಎರಡನೇ ಮೂರನೇ" },
  ml: { pay: "അടയ്ക്കൂ പേയ്മെന്റ്", yes: "ശരി ഓക്കെ ഉവ്വ് ശരിയാണ്", no: "അല്ല ഇല്ല തെറ്റ്", from: "നിന്ന് നിന്നും", to: "ലേക്ക് ക്ക്", cancel: "റദ്ദാക്ക", any: "ഏത് ഏതെങ്കിലും", nums: "പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത് പത്ത്", first: "ആദ്യത്തെ ആദ്യ രണ്ടാമത്തെ മൂന്നാമത്തെ" },
  bn: { pay: "পেমেন্ট", yes: "হ্যা ঠিক আচ্ছা ওকে", no: "নয় ভুল", from: "থেকে", to: "পর্যন্ত", cancel: "বাতিল", tomorrow: "কাল", nums: "শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ", first: "প্রথম প্রথমটা দ্বিতীয় তৃতীয়" },
  mr: { pay: "पेमेंट", yes: "होय बरोबर ठीक ओके", no: "नाही चूक", from: "हून ून पासून वरून", to: "ला पर्यंत", cancel: "रद्द", any: "कोणत्याही कोणतीही कोणताही", nums: "शून्य एक दोन तीन चार पाच सहा सात आठ नऊ दहा", first: "पहिली पहिला दुसरी तिसरी" },
  gu: { pay: "ચુકવણી પેમેન્ટ", yes: "હાં બરાબર ઠીક ઓકે", no: "નહીં નથી ખોટું", from: "થી", to: "સુધી", cancel: "રદ", tomorrow: "કાલે", nums: "શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ", first: "પહેલી પહેલો બીજી ત્રીજી" },
  pa: { pay: "ਭੁਗਤਾਨ ਪੇਮੈਂਟ", yes: "ਹਾਂਜੀ ਠੀਕ ਸਹੀ ਓਕੇ", no: "ਨਾ ਗਲਤ", from: "ਤੋਂ", to: "ਤੱਕ", cancel: "ਰੱਦ", tomorrow: "ਕੱਲ", nums: "ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ ਦਸ", first: "ਪਹਿਲੀ ਪਹਿਲਾ ਦੂਜੀ ਤੀਜੀ" },
};

/** Bus words are borrowed from English in every language, so they are mapped back before matching. */
const LOANWORDS: [RegExp, string][] = [
  [/एसी|ஏசி|ఏసీ|ఏసి|ಎಸಿ|എസി|এসি|એસી|ਏਸੀ/g, " ac "],
  [/नॉन|नान|நான்(?= +ac)|நான்(?=ஏசி)|నాన్|ನಾನ್|നോൺ|নন|નોન|ਨਾਨ/g, " non "],
  [/स्लीपर|ஸ்லீப்பர்|స్లీపర్|ಸ್ಲೀಪರ್|സ്ലീപ്പർ|স্লিপার|સ્લીપર|ਸਲੀਪਰ/g, " sleeper "],
  [/सेमी|செமி|సెమీ|సెమి|ಸೆಮಿ|സെമി|সেমি|સેમી|ਸੈਮੀ/g, " semi "],
  [/सीटर|சீட்டர்|సీటర్|ಸೀಟರ್|സീറ്റർ|সিটার|સીટર|ਸੀਟਰ/g, " seater "],
];

export function normalise(s: string): string {
  let t = s.normalize("NFC").toLowerCase().replace(/[\u200b-\u200d]/g, "")
    .replace(/\p{Nd}/gu, (d) => (/[0-9]/.test(d) ? d : String(digitValue(d))));
  for (const [re, en] of LOANWORDS) t = t.replace(re, en);
  return t.replace(/\ba\.\s?c\b\.?/g, "ac").replace(/[,.!?;"“”।]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
}
/** Unicode digits sit in blocks of ten starting at a zero whose code point ends the run of non-digits. */
function digitValue(d: string): number {
  let cp = d.codePointAt(0)!, v = 0;
  while (v < 9 && /\p{Nd}/u.test(String.fromCodePoint(cp - 1))) { cp--; v++; }
  return v;
}

const words = (s: string | undefined) => (s ? normalise(s).split(" ") : []);

export interface Lexicon { pay: string[]; yes: string[]; no: string[]; from: string[]; to: string[]; cancel: string[]; tomorrow: string[]; dayAfter: string[]; any: string[]; nums: string[]; ordinals: string[][]; weekdays: string[][]; months: string[][]; label(key: string): string }

const cache = new Map<LanguageCode, Lexicon>();
export function lexicon(lang: LanguageCode): Lexicon | null {
  const x = EXTRA[lang], p = PHRASES[lang];
  if (!x || !p) return null;
  const hit = cache.get(lang);
  if (hit) return hit;
  const loc = language(lang).locale;
  // Weekday and month names come from the platform's own language data.
  const names = (opt: "weekday" | "month", n: number, at: (i: number) => Date) => Array.from({ length: n }, (_, i) =>
    [...new Set(["long", "short"].map((f) => normalise(new Intl.DateTimeFormat(loc, { [opt]: f, timeZone: "UTC" }).format(at(i)))))].filter((w) => [...w].length > 1));
  const f = words(x.first);
  const lex: Lexicon = {
    pay: words(x.pay), yes: [normalise(p.yes), ...words(x.yes)], no: [normalise(p.no), ...words(x.no)], from: words(x.from), to: words(x.to), cancel: words(x.cancel),
    tomorrow: [normalise(p.tomorrow), ...words(x.tomorrow)], dayAfter: [normalise(p.dayAfter)], any: [normalise(p.any), ...words(x.any)], nums: words(x.nums), ordinals: [[f[0], f[1]], [f[2]], [f[3]]],
    weekdays: names("weekday", 7, (i) => new Date(Date.UTC(2023, 0, 1 + i))), months: names("month", 12, (i) => new Date(Date.UTC(2023, i, 15))),
    label: (k) => normalise(p[k]),
  };
  cache.set(lang, lex);
  return lex;
}

/** Whole-word match that tolerates Indic case endings on longer words. */
export function has(text: string, word: string): boolean {
  if (!word) return false;
  if (word.includes(" ")) return text.includes(word);
  const chars = [...word];
  const stem = chars.length > 4 ? chars.slice(0, -1).join("") : word;
  return text.split(" ").some((t) => t === word || (chars.length > 2 && t.startsWith(stem) && !/^[a-z]/.test(word)));
}
export const any = (text: string, list: string[]) => list.some((w) => has(text, w));
