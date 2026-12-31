import type { Lexicon } from "./lexicon";
import { any } from "./lexicon";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const out = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => out(new Date(utc(ymd).getTime() + n * 864e5));
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);

/** Today on the passenger's own calendar. */
export function todayIn(tz: string, now = new Date()): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch { return todayIn("Asia/Kolkata", now); }
}

/** A real calendar day, choosing next year when this year's has passed. */
function make(today: string, day: number, month?: number, year?: number): string | undefined {
  const t = utc(today);
  let y = year ?? t.getUTCFullYear(), m = month ?? t.getUTCMonth();
  const build = () => { const d = new Date(Date.UTC(y, m, day)); return d.getUTCDate() === day ? out(d) : undefined; };
  let r = build();
  if (year === undefined && (!r || r < today)) {
    if (month === undefined) { m++; if (m > 11) { m = 0; y++; } } else y++;
    r = build();
  }
  return r;
}

export function parseDate(t: string, today: string, lex: Lexicon | null, expectsDate: boolean): string | undefined {
  let m: RegExpMatchArray | null;
  if ((m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) return make(today, +m[3], +m[2] - 1, +m[1]);
  // Day first, as written in India.
  if ((m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/)) && +m[2] <= 12) return make(today, +m[1], +m[2] - 1, m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : undefined);

  if (/day after tom+or+ow/.test(t) || (lex && any(t, lex.dayAfter))) return addDays(today, 2);
  if (/\btom+or+ow\b|\btmrw\b/.test(t) || (lex && any(t, lex.tomorrow))) return addDays(today, 1);
  if (/\b(today|tonight)\b/.test(t) || (lex && any(t, [lex.label("today")]))) return today;
  if ((m = t.match(/\b(?:in|after) (\d{1,2}) days?\b/))) return addDays(today, +m[1]);

  const month = MONTHS.findIndex((n, i) => new RegExp(`\\b${i === 4 ? "may" : `${n.slice(0, 3)}(?:${n.slice(3)}|t)?`}\\b`).test(t));
  const mi = month >= 0 ? month : (lex?.months.findIndex((ns) => any(t, ns)) ?? -1);
  if (mi >= 0) {
    const day = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
    const year = t.match(/\b(20\d{2})\b/);
    if (day && +day[1] >= 1 && +day[1] <= 31) return make(today, +day[1], mi, year ? +year[1] : undefined);
  }

  const en = DAYS.findIndex((d) => new RegExp(`\\b(?:${d}|${d.slice(0, 3)})\\b`).test(t));
  const wd = en >= 0 ? en : (lex?.weekdays.findIndex((ns) => any(t, ns)) ?? -1);
  if (wd >= 0) {
    const now = utc(today).getUTCDay();
    const ahead = (wd - now + 7) % 7 || 7;
    // "Next Monday" means the one in next week, counting weeks from Monday. It is always read back to confirm.
    if (/\bnext\b/.test(t)) return addDays(today, 7 - ((now + 6) % 7) + ((wd + 6) % 7));
    return addDays(today, ahead);
  }
  // Elsewhere "the 2nd" means an option, not a day.
  if (expectsDate && ((m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/)) || (m = t.match(/^(\d{1,2})$/)))) return +m[1] >= 1 && +m[1] <= 31 ? make(today, +m[1]) : undefined;
  return undefined;
}
