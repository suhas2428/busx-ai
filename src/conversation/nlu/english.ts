import type { LanguageCode } from "@/domain/languages";

/**
 * People mix English into every Indian language, and recognisers write it in the local script: "no need" arrives as
 * "நோ நீட்". Each such word is spelled by its sound, and the ones that belong to booking a bus are turned back into English.
 */
const START: Partial<Record<LanguageCode, number>> = { hi: 0x0900, mr: 0x0900, bn: 0x0980, pa: 0x0a00, gu: 0x0a80, ta: 0x0b80, te: 0x0c00, kn: 0x0c80, ml: 0x0d00 };
// Pairs that scripts write differently for the same English sound share a letter. T is the tongue-curled t and d that stand for English ones.
const CONSONANT: Record<number, string> = Object.fromEntries([
  [0x15, "k"], [0x16, "k"], [0x17, "k"], [0x18, "k"], [0x19, "n"], [0x1a, "c"], [0x1b, "c"], [0x1c, "c"], [0x1d, "c"], [0x1e, "n"], [0x1f, "T"], [0x20, "T"], [0x21, "T"], [0x22, "T"], [0x23, "n"],
  [0x24, "t"], [0x25, "t"], [0x26, "t"], [0x27, "t"], [0x28, "n"], [0x29, "n"], [0x2a, "p"], [0x2b, "p"], [0x2c, "b"], [0x2d, "b"], [0x2e, "m"], [0x2f, "y"], [0x30, "r"], [0x31, "r"], [0x32, "l"], [0x33, "l"], [0x34, "l"], [0x35, "v"], [0x36, "s"], [0x37, "s"], [0x38, "s"], [0x39, "h"],
]);
const VOWEL: Record<number, string> = Object.fromEntries([
  [0x05, "a"], [0x06, "a"], [0x07, "i"], [0x08, "i"], [0x09, "u"], [0x0a, "u"], [0x0d, "e"], [0x0e, "e"], [0x0f, "e"], [0x10, "ai"], [0x11, "o"], [0x12, "o"], [0x13, "o"], [0x14, "au"],
  [0x3e, "a"], [0x3f, "i"], [0x40, "i"], [0x41, "u"], [0x42, "u"], [0x45, "e"], [0x46, "e"], [0x47, "e"], [0x48, "ai"], [0x49, "o"], [0x4a, "o"], [0x4b, "o"], [0x4c, "au"], [0x57, "au"],
]);
const CHILLU: Record<string, string> = { "ൺ": "n", "ൻ": "n", "ർ": "r", "ൽ": "l", "ൾ": "l" };

/** Tamil has one letter each for b and p, and for s and ch. */
const adapt = (s: string, lang: LanguageCode) => (lang === "ta" ? s.replace(/b/g, "p").replace(/c/g, "s") : s);

export function bySound(word: string, lang: LanguageCode): string {
  const from = START[lang];
  if (from === undefined) return "";
  let out = "", open = false;
  // Malayalam writes the English t as a doubled r.
  for (const c of word.normalize("NFC").replace(/റ്റ/g, "ട")) {
    const at = c.codePointAt(0)! - from, k = lang === "bn" && at === 0x2d ? "v" : CONSONANT[at], v = VOWEL[at];
    if (CHILLU[c]) { out += (open ? "a" : "") + CHILLU[c]; open = false; continue; }
    if (at < 0 || at > 0x7f) { if (/\p{L}/u.test(c)) return ""; continue; }
    if (k) { out += (open ? "a" : "") + k; open = true; }
    else if (v) { out += at >= 0x3e ? v : (open ? "a" : "") + v; open = false; }
    else if (at === 0x4d) open = false;
    else if (at === 0x02 || at === 0x01 || at === 0x70) { out += (open ? "a" : "") + "n"; open = false; }
  }
  // Southern scripts mark a bare last consonant, so an unmarked one keeps its vowel.
  if (open && !["hi", "mr", "bn", "gu", "pa"].includes(lang)) out += "a";
  return adapt(out, lang).replace(/([a-zT])\1+/g, "$1").replace(/n[gk]$/, "n").replace(/u$/, (u) => (["te", "kn"].includes(lang) && out.length > 4 ? "" : u));
}

/** English words by the ways they sound, longest first. Words that mean something else in one of the languages are left out. */
const WORDS: [string, string][] = (`
no niT|no niTa=no need; noT nitet|noT niTeT|naT niTeT|noT niTaT|naT niTaT=no need; TonT|Tont|Tonat=don't; noT|naT=not; leTar=later; veiT|veyiT|veT=wait; sTop|sTap=stop; no taynk yu|no tanks|no tenks|no taynks|no tyanks=no; pe nau|pe nav|pe nava|pe nao=pay now; bek|byak=back; ko bek|ko byak|ko baik|ko bak|ko baiyk=go back; eni Taim|eni Taym|yeni Taim=any time; eni bas=any bus;
taT van|TaT van=that one; lauTar|lautar=louder; keT mi=get me; sTop lisnin|sTap lisnin|sTap lisanin=stop listening; sTarT ovar|sTarT over|sTarT ova=start over; ver em ai|ver aim ai|ver yam ai|veyar em ai=where am i; Te apTar Tumaro|Te apTar Tumoro=day after tomorrow;
yes|es|yas|yais|iyes|yep=yes; oke|okey|okai=okay; no|nov=no; nop=nope; neksT|neksTa|neksaT|naikasaT=next; ripiT|ripiTa=repeat; help|helpa=help; kansal|kensal|kansel|kensel|kyansal|kyansel|kensil|kainsal|kainsil|kyansil=cancel; kanparm|kanpam|kanparam|konparm=confirm; karekT|karekTa|kerekT=correct; rong|raang=wrong;
slo=slow; slovar|sloar|sloyar=slower; pasTar=faster; cenc|ceync=change; mor=more;
van|on|oyan=one; Tu=two; tri=three; por=four; paiv|paip=five; siks=six; sevan|seven|savan=seven; eT|eiT|eyT|eyiT=eight; nain=nine; Ten=ten; ciro|siro=zero; Tabal|Tabul=double; Tripal=triple;
parsT|pasT|pasaT|parsTa|pasTa=first; sekanT|sekenT|saikinT|sekanTa|sekenTa=second; tarT|tarTa=third;
Tumaro|Tumoro|Tumarov=tomorrow; TuTe=today; TunaiT=tonight; mornin|marnin|maranin|morinin=morning; ivnin|ivanin|ivinin|ivenin|iyvnin=evening; naiT|naiTa=night; apTarnun|apTarnuna|aapTarnun=afternoon;
sanTe=sunday; manTe=monday; TyusTe|TusTe=tuesday; venasTe|vensTe|veTnesTe=wednesday; tarsTe|tasTe=thursday; praiTe=friday; saTarTe|saTarTa|seTarTe=saturday;
vinTo|vinTov|vinTova|uinTo=window; lovar|lover|loyar|loar=lower; apar=upper; bert|barT|bart|bartT=berth; siT|siTa=seat; eni|yeni=any; enitin|yenitin=anything; mel|meyl=male; pimel|pimeyl=female;
`).split(";").flatMap((l) => { const [sounds, en] = l.trim().split("="); return sounds && en !== undefined ? sounds.split("|").map((s): [string, string] => [s.trim(), en]) : []; }).filter(([, en]) => en).sort((a, b) => b[0].split(" ").length - a[0].split(" ").length);
/** These are ordinary words in some languages, so they only count when nothing else was said. */
const ALONE = new Set(["mel", "meyl", "por", "on", "apar", "mor", "van", "eni", "yeni", "bert", "bart"]);

export function backToEnglish(text: string, lang: LanguageCode): string {
  if (START[lang] === undefined) return text;
  const words = text.split(" "), sounds = words.map((w) => bySound(w, lang)), out: string[] = [];
  for (let i = 0; i < words.length; ) {
    const hit = sounds[i] ? WORDS.find(([s]) => s.split(" ").every((p, n) => sounds[i + n] === adapt(p, lang)) && (words.length === 1 || !ALONE.has(s))) : undefined;
    out.push(hit ? hit[1] : words[i]);
    i += hit ? hit[0].split(" ").length : 1;
  }
  return out.join(" ");
}
