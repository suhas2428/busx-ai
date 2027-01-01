import type { LanguageCode } from "./languages";

export interface City {
  id: string;
  name: string;
  state: string;
  aliases: string[];
  /** Order: hi, ta, te, kn, ml, bn, gu, pa. Marathi reuses Hindi unless overridden. */
  native: string[];
  mr?: string;
}

const N: LanguageCode[] = ["hi", "ta", "te", "kn", "ml", "bn", "gu", "pa"];

export const CITIES: City[] = [
  { id: "chennai", name: "Chennai", state: "Tamil Nadu", aliases: ["madras", "chenai"], native: ["चेन्नई", "சென்னை", "చెన్నై", "ಚೆನ್ನೈ", "ചെന്നൈ", "চেন্নাই", "ચેન્નઈ", "ਚੇਨਈ"] },
  { id: "bengaluru", name: "Bengaluru", state: "Karnataka", aliases: ["bangalore", "bengalore", "banglore", "blr"], native: ["बेंगलुरु", "பெங்களூரு", "బెంగళూరు", "ಬೆಂಗಳೂರು", "ബെംഗളൂരു", "বেঙ্গালুরু", "બેંગલુરુ", "ਬੈਂਗਲੁਰੂ"] },
  { id: "hyderabad", name: "Hyderabad", state: "Telangana", aliases: ["secunderabad", "hydrabad"], native: ["हैदराबाद", "ஹைதராபாத்", "హైదరాబాద్", "ಹೈದರಾಬಾದ್", "ഹൈദരാബാദ്", "হায়দ্রাবাদ", "હૈદરાબાદ", "ਹੈਦਰਾਬਾਦ"] },
  { id: "mumbai", name: "Mumbai", state: "Maharashtra", aliases: ["bombay"], native: ["मुंबई", "மும்பை", "ముంబై", "ಮುಂಬೈ", "മുംബൈ", "মুম্বাই", "મુંબઈ", "ਮੁੰਬਈ"] },
  { id: "pune", name: "Pune", state: "Maharashtra", aliases: ["poona"], native: ["पुणे", "புனே", "పుణె", "ಪುಣೆ", "പൂനെ", "পুনে", "પુણે", "ਪੁਣੇ"] },
  { id: "delhi", name: "Delhi", state: "Delhi", aliases: ["new delhi"], native: ["दिल्ली", "டெல்லி", "ఢిల్లీ", "ದೆಹಲಿ", "ഡൽഹി", "দিল্লি", "દિલ્હી", "ਦਿੱਲੀ"] },
  { id: "jaipur", name: "Jaipur", state: "Rajasthan", aliases: [], native: ["जयपुर", "ஜெய்ப்பூர்", "జైపూర్", "ಜೈಪುರ", "ജയ്പൂർ", "জয়পুর", "જયપુર", "ਜੈਪੁਰ"] },
  { id: "kolkata", name: "Kolkata", state: "West Bengal", aliases: ["calcutta"], native: ["कोलकाता", "கொல்கத்தா", "కోల్‌కతా", "ಕೋಲ್ಕತ್ತಾ", "കൊൽക്കത്ത", "কলকাতা", "કોલકાતા", "ਕੋਲਕਾਤਾ"] },
  { id: "kochi", name: "Kochi", state: "Kerala", aliases: ["cochin", "ernakulam"], native: ["कोच्चि", "கொச்சி", "కొచ్చి", "ಕೊಚ್ಚಿ", "കൊച്ചി", "কোচি", "કોચી", "ਕੋਚੀ"] },
  { id: "thiruvananthapuram", name: "Thiruvananthapuram", state: "Kerala", aliases: ["trivandrum"], native: ["तिरुवनंतपुरम", "திருவனந்தபுரம்", "తిరువనంతపురం", "ತಿರುವನಂತಪುರ", "തിരുവനന്തപുരം", "তিরুবনন্তপুরম", "તિરુવનંતપુરમ", "ਤਿਰੂਵਨੰਤਪੁਰਮ"] },
  { id: "coimbatore", name: "Coimbatore", state: "Tamil Nadu", aliases: ["kovai"], native: ["कोयंबटूर", "கோயம்புத்தூர்", "కోయంబత్తూరు", "ಕೊಯಮತ್ತೂರು", "കോയമ്പത്തൂർ", "কোয়েম্বাটুর", "કોઈમ્બતુર", "ਕੋਇੰਬਟੂਰ"] },
  { id: "madurai", name: "Madurai", state: "Tamil Nadu", aliases: ["mathurai"], native: ["मदुरै", "மதுரை", "మదురై", "ಮಧುರೈ", "മധുര", "মাদুরাই", "મદુરાઈ", "ਮਦੁਰਾਈ"] },
  { id: "tiruchirappalli", name: "Tiruchirappalli", state: "Tamil Nadu", aliases: ["trichy", "tiruchi"], native: ["तिरुचिरापल्ली", "திருச்சி", "తిరుచ్చి", "ತಿರುಚ್ಚಿ", "തിരുച്ചി", "তিরুচিরাপল্লি", "તિરુચિરાપલ્લી", "ਤਿਰੂਚਿਰਾਪੱਲੀ"] },
  { id: "salem", name: "Salem", state: "Tamil Nadu", aliases: [], native: ["सेलम", "சேலம்", "సేలం", "ಸೇಲಂ", "സേലം", "সালেম", "સેલમ", "ਸੇਲਮ"] },
  { id: "mysuru", name: "Mysuru", state: "Karnataka", aliases: ["mysore"], native: ["मैसूर", "மைசூர்", "మైసూరు", "ಮೈಸೂರು", "മൈസൂരു", "মহীশূর", "મૈસૂર", "ਮੈਸੂਰ"] },
  { id: "vijayawada", name: "Vijayawada", state: "Andhra Pradesh", aliases: ["bezawada"], native: ["विजयवाड़ा", "விஜயவாடா", "విజయవాడ", "ವಿಜಯವಾಡ", "വിജയവാഡ", "বিজয়ওয়াড়া", "વિજયવાડા", "ਵਿਜੇਵਾੜਾ"] },
  { id: "visakhapatnam", name: "Visakhapatnam", state: "Andhra Pradesh", aliases: ["vizag", "vishakhapatnam"], native: ["विशाखापत्तनम", "விசாகப்பட்டினம்", "విశాఖపట్నం", "ವಿಶಾಖಪಟ್ಟಣ", "വിശാഖപട്ടണം", "বিশাখাপত্তনম", "વિશાખાપટ્ટનમ", "ਵਿਸ਼ਾਖਾਪਟਨਮ"] },
  { id: "tirupati", name: "Tirupati", state: "Andhra Pradesh", aliases: ["tirupathi"], native: ["तिरुपति", "திருப்பதி", "తిరుపతి", "ತಿರುಪತಿ", "തിരുപ്പതി", "তিরুপতি", "તિરુપતિ", "ਤਿਰੂਪਤੀ"] },
  { id: "ahmedabad", name: "Ahmedabad", state: "Gujarat", aliases: ["amdavad"], native: ["अहमदाबाद", "அகமதாபாத்", "అహ్మదాబాద్", "ಅಹಮದಾಬಾದ್", "അഹമ്മദാബാദ്", "আহমেদাবাদ", "અમદાવાદ", "ਅਹਿਮਦਾਬਾਦ"] },
  { id: "surat", name: "Surat", state: "Gujarat", aliases: [], native: ["सूरत", "சூரத்", "సూరత్", "ಸೂರತ್", "സൂറത്ത്", "সুরাট", "સુરત", "ਸੂਰਤ"] },
  { id: "nagpur", name: "Nagpur", state: "Maharashtra", aliases: [], native: ["नागपुर", "நாக்பூர்", "నాగ్‌పూర్", "ನಾಗಪುರ", "നാഗ്പൂർ", "নাগপুর", "નાગપુર", "ਨਾਗਪੁਰ"], mr: "नागपूर" },
  { id: "lucknow", name: "Lucknow", state: "Uttar Pradesh", aliases: [], native: ["लखनऊ", "லக்னோ", "లక్నో", "ಲಕ್ನೋ", "ലഖ്‌നൗ", "লখনউ", "લખનઉ", "ਲਖਨਊ"] },
  { id: "chandigarh", name: "Chandigarh", state: "Chandigarh", aliases: [], native: ["चंडीगढ़", "சண்டிகர்", "చండీగఢ్", "ಚಂಡೀಗಢ", "ചണ്ഡീഗഢ്", "চণ্ডীগড়", "ચંદીગઢ", "ਚੰਡੀਗੜ੍ਹ"] },
  { id: "amritsar", name: "Amritsar", state: "Punjab", aliases: [], native: ["अमृतसर", "அமிர்தசரஸ்", "అమృత్‌సర్", "ಅಮೃತಸರ", "അമൃത്‌സർ", "অমৃতসর", "અમૃતસર", "ਅੰਮ੍ਰਿਤਸਰ"] },
  { id: "bhubaneswar", name: "Bhubaneswar", state: "Odisha", aliases: ["bhubaneshwar"], native: ["भुवनेश्वर", "புவனேஸ்வர்", "భువనేశ్వర్", "ಭುವನೇಶ್ವರ", "ഭുവനേശ്വർ", "ভুবনেশ্বর", "ભુવનેશ્વર", "ਭੁਵਨੇਸ਼ਵਰ"] },
  { id: "guwahati", name: "Guwahati", state: "Assam", aliases: ["gauhati"], native: ["गुवाहाटी", "குவஹாத்தி", "గువాహటి", "ಗುವಾಹಟಿ", "ഗുവാഹത്തി", "গুয়াহাটি", "ગુવાહાટી", "ਗੁਹਾਟੀ"] },
  // Same name, different states: the assistant must ask which one.
  { id: "aurangabad-mh", name: "Aurangabad", state: "Maharashtra", aliases: ["sambhajinagar"], native: ["औरंगाबाद", "அவுரங்காபாத்", "ఔరంగాబాద్", "ಔರಂಗಾಬಾದ್", "ഔറംഗാബാദ്", "ঔরঙ্গাবাদ", "ઔરંગાબાદ", "ਔਰੰਗਾਬਾਦ"] },
  { id: "aurangabad-br", name: "Aurangabad", state: "Bihar", aliases: [], native: ["औरंगाबाद", "அவுரங்காபாத்", "ఔరంగాబాద్", "ಔರಂಗಾಬಾದ್", "ഔറംഗാബാദ്", "ঔরঙ্গাবাদ", "ઔરંગાબાદ", "ਔਰੰਗਾਬਾਦ"] },
];

export const city = (id: string) => CITIES.find((c) => c.id === id);

export function cityName(id: string, lang: LanguageCode = "en"): string {
  const c = city(id);
  if (!c) return id;
  if (lang === "mr") return c.mr ?? c.native[0];
  return c.native[N.indexOf(lang)] ?? c.name;
}

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/\u200c|\u200d/g, "");

/** Case endings change the last letter of Indic names, so match on a shortened stem. */
function stem(name: string): string {
  const chars = [...norm(name)];
  return chars.slice(0, Math.max(3, chars.length - 2)).join("");
}

export interface CityMention { ids: string[]; start: number; end: number }

/** Every city named in the text, in order. More than one id means the name is ambiguous. */
export function findCities(text: string): CityMention[] {
  const t = norm(text);
  const found: CityMention[] = [];
  const add = (id: string, start: number, end: number) => {
    const same = found.find((f) => f.start === start && f.end === end);
    if (same) { if (!same.ids.includes(id)) same.ids.push(id); return; }
    const overlap = found.findIndex((f) => start < f.end && end > f.start);
    if (overlap >= 0) {
      if (end - start <= found[overlap].end - found[overlap].start) return;
      found.splice(overlap, 1);
    }
    found.push({ ids: [id], start, end });
  };
  for (const c of CITIES) {
    for (const a of [c.name, ...c.aliases]) {
      for (const m of t.matchAll(new RegExp(`\\b${norm(a)}\\b`, "g"))) add(c.id, m.index, m.index + a.length);
    }
    for (const n of [...c.native, ...(c.mr ? [c.mr] : [])]) {
      const s = stem(n);
      for (let i = t.indexOf(s); i >= 0; i = t.indexOf(s, i + s.length)) add(c.id, i, i + s.length);
    }
  }
  // A state name settles an ambiguous city.
  for (const f of found) {
    if (f.ids.length > 1) {
      const byState = f.ids.filter((id) => t.includes(city(id)!.state.toLowerCase()));
      if (byState.length === 1) f.ids = byState;
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** The nearest town to a word in an Indian script. The start of the word is compared, because endings such as "to" and "from" are joined to it. */
function guessNative(text: string): string | null {
  let best: { id: string; d: number } | null = null;
  for (const w of norm(text).match(/[\u0900-\u0d7f]{4,}/g) ?? []) for (const c of CITIES) for (const n of [...c.native, ...(c.mr ? [c.mr] : [])].map(norm)) {
    if (n.length < 5) continue;
    const d = Math.min(...[-1, 0, 1].map((k) => distance(w.slice(0, n.length + k), n)));
    // Listeners rarely get the first sound wrong, so a different one must be the only difference.
    if (d <= (w[0] === n[0] ? Math.floor(n.length / 3) : 1) && (!best || d / n.length < best.d)) best = { id: c.id, d: d / n.length };
  }
  return (best as { id: string } | null)?.id ?? null;
}

/** A likely misheard city. Always confirmed with the passenger, never applied directly. */
export function guessCity(text: string): string | null {
  const native = guessNative(text);
  if (native) return native;
  const all = norm(text).match(/[a-z]+/g) ?? [], words = all.filter((w) => w.length >= 5);
  let best: { id: string; d: number } | null = null;
  for (const w of words) for (const c of CITIES) for (const n of [c.name, ...c.aliases]) {
    if (n.length < 5) continue;
    const d = distance(w, norm(n));
    if (d <= Math.max(1, Math.floor(n.length / 4)) && (!best || d < best.d)) best = { id: c.id, d };
  }
  if (best) return best.id;
  // Recognisers split unfamiliar names into English words, such as "my sore" or "coach in". Compare how they sound instead.
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= all.length; i++) {
    const heard = sound(all.slice(i, i + n).join(""));
    if (heard.length < 3) continue;
    for (const c of CITIES) for (const name of [c.name, ...c.aliases]) { const s = sound(norm(name)); const d = heard === s ? 0 : s.length > 4 && distance(heard, s) === 1 ? 1 : 9; if (d < 9 && (!best || d < (best as { d: number }).d)) best = { id: c.id, d }; }
  }
  return (best as { id: string } | null)?.id ?? null;
}
/** The consonants of a name, with the pairs that Indian and English spelling mix up made equal. */
function sound(s: string): string {
  return s.replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/sh|ch|tch/g, "C").replace(/th/g, "t").replace(/dh/g, "d").replace(/([bgkj])h/g, "$1").replace(/ck|c|q/g, "k").replace(/[wv]/g, "v").replace(/z/g, "s").replace(/(?!^)[aeiouyh]/g, "").replace(/(.)\1+/g, "$1");
}

export function searchCities(query: string): City[] {
  const q = norm(query).trim();
  if (!q) return CITIES;
  return CITIES.filter((c) => [c.name, ...c.aliases, ...c.native, c.mr ?? ""].some((n) => norm(n).startsWith(q)));
}
