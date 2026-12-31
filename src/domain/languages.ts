export type LanguageCode =
  | "en" | "hi" | "ta" | "te" | "kn" | "ml" | "bn" | "mr" | "gu" | "pa" | "or" | "as"
  | "ur" | "sa" | "ks" | "sd" | "ne" | "kok" | "mai" | "doi" | "brx" | "mni" | "sat";

export interface Language {
  code: LanguageCode;
  name: string;
  native: string;
  /** BCP-47 tag for browser speech and Intl formatting. */
  locale: string;
  dir?: "rtl";
  /**
   * Phrases and understanding are built in. Other languages go through the
   * translation service, and reply in English when it is not configured.
   */
  builtIn: boolean;
}

/** The 22 scheduled languages of India plus English. */
export const LANGUAGES: Language[] = [
  { code: "en", name: "English", native: "English", locale: "en-IN", builtIn: true },
  { code: "hi", name: "Hindi", native: "हिन्दी", locale: "hi-IN", builtIn: true },
  { code: "ta", name: "Tamil", native: "தமிழ்", locale: "ta-IN", builtIn: true },
  { code: "te", name: "Telugu", native: "తెలుగు", locale: "te-IN", builtIn: true },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ", locale: "kn-IN", builtIn: true },
  { code: "ml", name: "Malayalam", native: "മലയാളം", locale: "ml-IN", builtIn: true },
  { code: "bn", name: "Bengali", native: "বাংলা", locale: "bn-IN", builtIn: true },
  { code: "mr", name: "Marathi", native: "मराठी", locale: "mr-IN", builtIn: true },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી", locale: "gu-IN", builtIn: true },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ", locale: "pa-IN", builtIn: true },
  { code: "or", name: "Odia", native: "ଓଡ଼ିଆ", locale: "or-IN", builtIn: false },
  { code: "as", name: "Assamese", native: "অসমীয়া", locale: "as-IN", builtIn: false },
  { code: "ur", name: "Urdu", native: "اردو", locale: "ur-IN", dir: "rtl", builtIn: false },
  { code: "sa", name: "Sanskrit", native: "संस्कृतम्", locale: "sa-IN", builtIn: false },
  { code: "ks", name: "Kashmiri", native: "کٲشُر", locale: "ks-IN", dir: "rtl", builtIn: false },
  { code: "sd", name: "Sindhi", native: "سنڌي", locale: "sd-IN", dir: "rtl", builtIn: false },
  { code: "ne", name: "Nepali", native: "नेपाली", locale: "ne-IN", builtIn: false },
  { code: "kok", name: "Konkani", native: "कोंकणी", locale: "kok-IN", builtIn: false },
  { code: "mai", name: "Maithili", native: "मैथिली", locale: "mai-IN", builtIn: false },
  { code: "doi", name: "Dogri", native: "डोगरी", locale: "doi-IN", builtIn: false },
  { code: "brx", name: "Bodo", native: "बर'", locale: "brx-IN", builtIn: false },
  { code: "mni", name: "Manipuri", native: "ꯃꯩꯇꯩꯂꯣꯟ", locale: "mni-IN", builtIn: false },
  { code: "sat", name: "Santali", native: "ᱥᱟᱱᱛᱟᱲᱤ", locale: "sat-IN", builtIn: false },
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function language(code: string): Language {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

/** Finds a language named in speech, by English or native name. */
export function languageFromText(text: string): LanguageCode | null {
  const t = text.normalize("NFC").toLowerCase();
  // Native names of closely related scripts differ, so a plain contains-check is safe.
  const hit = LANGUAGES.find((l) => new RegExp(`\\b${l.name.toLowerCase()}\\b`).test(t) || t.includes(l.native.normalize("NFC").toLowerCase()));
  if (hit) return hit.code;
  const variants: Record<string, LanguageCode> = {
    हिंदी: "hi", bangla: "bn", oriya: "or", inglish: "en", தமிழ: "ta", इंग्लिश: "en", अंग्रेज़ी: "en", अंग्रेजी: "en",
    ஆங்கில: "en", ఇంగ్లీష: "en", ಇಂಗ್ಲಿಷ: "en", ഇംഗ്ലീഷ: "en", ইংরেজি: "en", इंग्रजी: "en", અંગ્રેજી: "en", ਅੰਗਰੇਜ਼ੀ: "en",
  };
  for (const [word, code] of Object.entries(variants)) if (t.includes(word.normalize("NFC"))) return code;
  return null;
}
