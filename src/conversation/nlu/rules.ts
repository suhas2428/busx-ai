import { findCities, guessCity } from "@/domain/cities";
import { languageFromText } from "@/domain/languages";
import { TIME_RANGES, type BusType, type TimeRange } from "@/domain/types";
import { backToEnglish } from "./english";
import { any, has, lexicon, normalise, type Lexicon } from "./lexicon";
import { parseDate } from "./dates";
import type { Intent, Nlu, NluInput } from "./types";

const EN_NUMS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const EN_TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

export function parseNumber(t: string, lex: Lexicon | null): number | undefined {
  const d = t.match(/\b\d{1,3}\b/);
  if (d) return +d[0];
  const w = t.replace(/-/g, " ").split(" ");
  for (let i = 0; i < w.length; i++) {
    const tens = EN_TENS.indexOf(w[i]);
    if (tens >= 0) { const u = EN_NUMS.indexOf(w[i + 1]); return (tens + 2) * 10 + (u > 0 && u < 10 ? u : 0); }
    const n = EN_NUMS.indexOf(w[i]);
    if (n >= 0) return n;
  }
  if (lex) {
    const i = lex.nums.findIndex((n) => w.includes(n));
    if (i >= 0) return i;
  }
  return undefined;
}
function ordinal(t: string, lex: Lexicon | null): number | undefined {
  const d = t.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
  if (d) return +d[1];
  const en = ["first", "second", "third", "fourth", "fifth", "sixth"].findIndex((o) => has(t, o));
  if (en >= 0) return en + 1;
  const i = lex?.ordinals.findIndex((o) => any(t, o.filter(Boolean))) ?? -1;
  return i >= 0 ? i + 1 : undefined;
}

/** Phone numbers are spoken digit by digit, with "double" and "triple". */
export function spokenDigits(text: string, lang: NluInput["lang"]): string {
  const lex = lexicon(lang);
  let out = "", times = 1;
  for (const w of backToEnglish(normalise(text).replace(/[-+()]/g, " "), lang).split(" ")) {
    if (w === "double") { times = 2; continue; }
    if (w === "triple") { times = 3; continue; }
    const n = w === "oh" ? 0 : EN_NUMS.slice(0, 10).indexOf(w) >= 0 ? EN_NUMS.indexOf(w) : (lex?.nums.slice(0, 10).indexOf(w) ?? -1);
    const digits = /^\d+$/.test(w) ? w : n >= 0 ? String(n) : "";
    out += digits.repeat(digits ? times : 0);
    times = 1;
  }
  return out;
}

function clock(h: string, m: string | undefined, ap: string | undefined, hint?: string): number {
  let H = +h % 24;
  const p = ap ?? hint;
  if (p?.startsWith("p") && H < 12) H += 12;
  if (p?.startsWith("a") && H === 12) H = 0;
  return H * 60 + +(m ?? 0);
}
function parseTime(t: string, lex: Lexicon | null): TimeRange | undefined {
  const T = String.raw`(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m|p\.m)?`;
  let m: RegExpMatchArray | null;
  if ((m = t.match(new RegExp(`\\b(?:between|from)\\s+${T}\\s+(?:and|to)\\s+${T}`))) && (m[3] || m[6])) {
    const from = clock(m[1], m[2], m[3], m[6]), to = clock(m[4], m[5], m[6], m[3]);
    return { from, to: to < from ? to + 1440 : to, label: "exact" };
  }
  if ((m = t.match(new RegExp(`\\b(after|before)\\s+${T}`))) && m[4]) { const at = clock(m[2], m[3], m[4]); return m[1] === "after" ? { from: at, to: 1440, label: "exact" } : { from: 0, to: at, label: "exact" }; }
  if ((m = t.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m|p\.m)\b/)) || (m = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) { const at = clock(m[1], m[2], m[3]); return { from: Math.max(0, at - 60), to: at + 60, label: "exact" }; }
  if (/\bany ?time\b/.test(t)) return TIME_RANGES.any;
  if (/early morning|\bdawn\b/.test(t)) return TIME_RANGES.early;
  // "Early" first: in several languages it contains the word for morning.
  for (const k of ["early", "afternoon", "morning", "evening", "night"] as const) if (has(t, k) || (k === "night" && /\btonight\b/.test(t)) || (lex && has(t, lex.label(k)))) return TIME_RANGES[k];
  return undefined;
}

function parseBus(t: string, lex: Lexicon | null): Pick<Nlu, "busType" | "busBase" | "ac"> {
  const non = /\bnon[\s-]*ac\b|without ac|no ac\b|\bordinary\b/.test(t);
  const ac = non ? false : /\bac\b|air[\s-]?condition/.test(t) ? true : undefined;
  const base = /semi[\s-]*sleeper|\bsemi\b/.test(t) ? "SEMI_SLEEPER" : /\bsleeper\b/.test(t) ? "SLEEPER" : /\bseater\b|\bsitting\b/.test(t) ? "SEATER" : undefined;
  if (base && ac !== undefined) return { busType: `${ac ? "" : "NON_"}AC_${base}` as BusType };
  if (base) return { busBase: base };
  if (ac !== undefined) return { ac };
  if (/\bany\b.*\bbus\b|\bany (?:type|available|bus|of them)\b/.test(t) || (lex && any(t, lex.any))) return { busType: "ANY" };
  return {};
}

const INTENTS: [Intent, RegExp][] = [
  ["restart", /start (?:over|again|afresh)|\breset\b|begin again/],
  ["repeat", /\brepeat\b|say (?:that|it) again|\bpardon\b|come again|one more time/],
  ["pause", /\b(?:stop|quit) (?:listening|talking|speaking)\b|^(?:please )?(?:stop|pause|be quiet|quiet|go to sleep)(?: please)?$/],
  ["back", /\bgo back\b|\bprevious (?:question|step)\b|^(?:back|undo)$|\bundo that\b/],
  ["where", /\bwhere (?:am i|are we)\b|\bwhat (?:have i|did i|do you have|have you got)\b|\bso far\b/],
  ["slower", /\b(?:speak|talk|read|go|say it|more) (?:more )?slow(?:er|ly)?\b|^(?:slower|slow|slow down|too fast)$|\bslow down\b/],
  ["faster", /\b(?:speak|talk|read|go|say it) (?:more )?(?:faster|quickly)\b|^(?:faster|speed up|too slow)$/],
  ["cancel", /\bcancel(?!lation (?:policy|charge))/],
  ["trips", /(?:my|show|previous|past) (?:previous |past |all )?(?:bookings?|trips?)\b/],
  ["policy", /(?:cancellation|refund) (?:policy|charge)/],
  ["boardInfo", /when should i (?:reach|be|arrive|come)|where (?:is|do i).*(?:board|bus stop|catch)|boarding (?:location|time|point)\??$|what time (?:should|do) i (?:reach|be|board)/],
  ["arrival", /what time (?:will|do) (?:i|we) (?:arrive|reach)|when (?:will|do) (?:i|we) (?:arrive|reach|get)|arrival time/],
  ["seatInfo", /(?:what|which) is my seat|my seat number/],
  ["ticket", /(?:where|show|open|download|send).*\bticket\b|\bmy ticket\b/],
  ["compare", /\bcompare\b|difference between/],
  ["details", /\bdetails?\b|tell me more|hear more|more (?:about|info)/],
  ["cheaper", /\bcheap|lowest (?:price|fare)|less expensive/],
  ["earliest", /\bearliest\b|leaves? first/],
  ["fastest", /\bfastest\b|\bquickest\b|shortest/],
  ["listSeats", /(?:show|list|which|what).*(?:seats?|berths?).*(?:available|free|left)?/],
  ["remove", /\b(?:remove|unselect|deselect|drop)\b.*\bseat|\bremove\b/],
  ["pay", /\bpay\b|payment|\bcheckout\b/],
  ["more", /\bmore\b|\bnext (?:ones?|options?|bus(?:es)?)\b|other (?:options|buses)/],
  ["help", /\bhelp\b|what can (?:i|you)|how (?:do|does) (?:this|it)/],
  ["change", /\bchange\b|\bedit\b|\bcorrect (?:my|the)\b|\bactually\b|\binstead\b|\bmodify\b/],
  ["book", /\bbook\b|\btravel\b|\bbus ticket\b|\bticket\b|\bgo to\b|\bjourney\b/],
];

export function parseSeat(t: string): string | undefined {
  // Speech recognisers write "L5" as "l 5", "el 5" or "L five".
  const s = t.replace(/\bel\b/g, "l").replace(/\byou(?= ?\d)/g, "u").replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)\b/g, (w) => String(EN_NUMS.indexOf(w)));
  const berth = s.match(/\b([lu])[\s-]?(\d{1,2})\b/) ?? s.match(/\b(lower|upper) (?:berth )?(?:number )?(\d{1,2})\b/);
  if (berth) return `${berth[1][0].toUpperCase()}${+berth[2]}`;
  const seat = s.match(/\b(\d{1,2})[\s-]?([a-d])\b(?! (?:seat|window|lower|upper))/);
  return seat ? `${+seat[1]}${seat[2].toUpperCase()}` : undefined;
}

/** Number words as recognisers misspell them, and as people mix them into English: "to", "for", "do", "teen". Only used when a number was asked for. */
const SOUNDS: Record<string, string> = { won: "1", wan: "1", ek: "1", to: "2", too: "2", tu: "2", do: "2", tree: "3", free: "3", teen: "3", for: "4", fore: "4", char: "4", chaar: "4", paanch: "5", panch: "5", sex: "6", sicks: "6", ate: "8" };
export function soundsLikeNumber(text: string): string {
  const w = normalise(text).split(" ");
  const at = w.length === 1 ? 0 : w.length <= 4 && /^(?:option|number|bus|the)$/.test(w[w.length - 2]) ? w.length - 1 : -1;
  return at >= 0 && SOUNDS[w[at]] ? [...w.slice(0, at), SOUNDS[w[at]]].join(" ") : text;
}

/** Offline understanding for the ten built-in languages. No text leaves the server. */
export function parseRules({ text, lang, step, today }: NluInput): Nlu {
  const t = backToEnglish(normalise(text), lang);
  const lex = lexicon(lang);
  const L = (k: string) => lex !== null && has(t, lex.label(k));
  const r: Nlu = {};
  if (!t) return r;

  const no = /^(?:no|nope|nah|not?)\b(?! *ac)|^know$|\b(?:nahi|nahin|nehi|illa|illai|vendaa?m?|vaddu|kaadu|beda)\b|\b(?:wrong|incorrect|not correct|don'?t)\b|\b(?:nothing|none|skip)\b/.test(t) || (lex !== null && any(t, lex.no));
  const yes = /\b(?:yes|yess|yas|yeah|yea|ya|yep|yup|haan|haanji|hanji|aama|aamam|avunu|howdu|ok|okay|sure|correct|right|confirm|proceed|go ahead|fine|please do)\b/.test(t) || (lex !== null && any(t, lex.yes));
  if (no) r.no = true; else if (yes) r.yes = true;

  r.intent = INTENTS.find(([, re]) => re.test(t))?.[0];
  if (lex) {
    const own: [Intent, string][] = [["restart", "startOver"], ["repeat", "repeat"], ["back", "goBack"], ["slower", "slower"], ["faster", "faster"], ["where", "whereAmI"], ["pause", "stopWord"], ["trips", "trips"], ["pay", "payNow"], ["cheaper", "cheaper"], ["more", "more"], ["help", "helpWord"], ["change", "change"]];
    r.intent ??= any(t, lex.cancel) ? "cancel" : own.find(([, k]) => L(k))?.[0];
    if (step === "PAYMENT" && any(t, lex.pay)) r.intent ??= "pay";
  }
  if (step === "LANGUAGE" || /\b(?:speak|talk|language|switch)\b|\b(?:continue|change|reply|answer) (?:in|to)\b(?!.*nadu)/.test(t) || (step !== "PASSENGER" && t.split(" ").length <= 2 && languageFromText(t) !== null)) r.language = languageFromText(t) ?? undefined;

  const cities = findCities(t);
  cities.forEach((c, i) => {
    const before = t.slice(i ? cities[i - 1].end : 0, c.start);
    // Look a little past the name: endings such as "லிருந்து" attach to it.
    const after = t.slice(c.end, Math.min(cities[i + 1]?.start ?? t.length, c.end + 14));
    const tail = after.replace(/^[^\s]{0,3}(?=\s)/, "");
    if (/\bfrom\s*$|\bleaving\s*$/.test(before) || lex?.from.some((w) => after.includes(w))) r.source ??= c.ids;
    else if (/\b(?:to|for|reach|towards)\s*$/.test(before) || lex?.to.some((w) => after.startsWith(w) || tail.trimStart().startsWith(w) || after.slice(0, 5).includes(w))) r.destination ??= c.ids;
    else r.city ??= c.ids;
  });
  // Two cities with one unmarked: the unmarked one is the other end.
  if (r.city && cities.length >= 2) {
    if (!r.source && !r.destination) { r.source = cities[0].ids; r.destination = cities[1].ids; }
    else if (!r.source) r.source = r.city; else if (!r.destination) r.destination = r.city;
    delete r.city;
  }
  if (!cities.length && (step === "SOURCE" || step === "DESTINATION")) r.guess = guessCity(t) ?? undefined;

  r.date = parseDate(t, today, lex, step === "DATE" || step === "CONFIRM_DATE" || /\bon (?:the )?\d/.test(t));
  r.time = parseTime(t, lex);
  // "Any" answers whichever question was asked.
  if (step === "TIME" && !r.time && (has(t, "any") || (lex && any(t, lex.any)))) r.time = TIME_RANGES.any;
  Object.assign(r, parseBus(t, lex));
  if (step === "BUS_TYPE" && /^any\b/.test(t)) r.busType = "ANY";
  if (step === "TIME" || step === "PREFERENCES") { if (r.busType === "ANY") delete r.busType; }

  const people = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:people|persons?|passengers?|adults?|tickets?|seats?|of us)\b/);
  if (people) r.count = parseNumber(people[1], null);
  else if (/\b(?:just me|only me|myself|alone|solo)\b/.test(t)) r.count = 1;
  r.number = ordinal(t, lex) ?? (/\blast\b/.test(t) ? -1 : parseNumber(/\b(?:the|this|that)\b.* one$/.test(t) ? t.slice(0, -4) : t, lex));

  if (/\bany(?:thing| ?one)?\b|\bwhichever\b|\bwhatever\b|\byou (?:choose|pick|decide)\b|\bbest\b/.test(t) || (lex && any(t, lex.any))) r.anything = true;
  const p: NonNullable<Nlu["prefs"]> = {};
  const budget = t.replace(/(\d),(\d)/g, "$1$2").match(/(?:under|below|less than|within|budget|max(?:imum)?|up to)\D{0,14}(\d{3,5})/) ?? t.match(/(?:₹|rs\.?|rupees)\s*(\d{3,5})|(\d{3,5})\s*(?:rs|rupees|रुपये|ரூபாய்|రూపాయలు|ರೂಪಾಯಿ|രൂപ|টাকা|રૂપિયા|ਰੁਪਏ)/);
  if (budget) p.maxFarePaise = +(budget[1] ?? budget[2]) * 100;
  if (has(t, "window") || L("window")) p.window = true;
  if (/\blower\b|\bbottom\b/.test(t) || L("lowerBerth") || (lex && has(t, lex.label("lowerBerth").split(" ")[0]))) p.lower = true;
  if (/\bupper\b|\btop berth\b/.test(t) || (lex && has(t, lex.label("upperBerth").split(" ")[0]))) p.upper = true;
  if (/\btoilet|washroom|restroom|bathroom/.test(t)) p.toilet = true;
  if (/\bcharg(?:ing|er)|plug point/.test(t)) p.charging = true;
  if (/\btrack/.test(t)) p.tracking = true;
  if (/accessib|wheel ?chair|disab|ramp/.test(t)) p.accessible = true;
  if (Object.keys(p).length) r.prefs = p;
  r.seatKind = p.lower ? "lower" : p.upper ? "upper" : p.window ? "window" : undefined;
  if (step === "SEATS") r.seat = parseSeat(t);

  r.gender = /\b(?:female|woman|lady|girl)\b/.test(t) || L("female") ? "female" : /\b(?:male|man|gentleman|boy)\b/.test(t) || L("male") ? "male" : /\b(?:other|transgender|non-?binary)\b/.test(t) || L("other") ? "other" : undefined;
  const help: Nlu["assistance"] = [];
  if (/wheel ?chair/.test(t)) help.push("wheelchair");
  if (/board(?:ing)?|climb|steps/.test(t)) help.push("boarding");
  if (p.lower) help.push("lower_berth");
  if (/blind|vision|visual|see\b|sight/.test(t)) help.push("visual");
  if (/deaf|hearing|hear\b/.test(t)) help.push("hearing");
  if (help.length) r.assistance = help;
  r.field = (["name", "age", "phone", "gender"] as const).find((f) => (f !== "gender" && L(`${f}Word`)) || new RegExp(f === "phone" ? "phone|mobile|number" : `\\b${f}\\b`).test(t));
  return r;
}
