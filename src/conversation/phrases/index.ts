import type { LanguageCode } from "@/domain/languages";
import en from "./en"; import hi from "./hi"; import ta from "./ta"; import te from "./te"; import kn from "./kn";
import ml from "./ml"; import bn from "./bn"; import mr from "./mr"; import gu from "./gu"; import pa from "./pa";

const parse = (raw: string) => Object.fromEntries(raw.trim().split("\n").map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1)]; })) as Record<string, string>;

export const PHRASES: Partial<Record<LanguageCode, Record<string, string>>> = Object.fromEntries(
  Object.entries({ en, hi, ta, te, kn, ml, bn, mr, gu, pa }).map(([k, v]) => [k, parse(v)]));

export type Vars = Record<string, string | number>;

/** Text in the passenger's language, or English when that language needs the translation service. */
export function say(lang: LanguageCode, key: string, vars: Vars = {}): string {
  const t = PHRASES[lang]?.[key] ?? PHRASES.en![key];
  if (t === undefined) throw new Error(`Missing phrase: ${key}`);
  return t.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
