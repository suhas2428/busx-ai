import { CITIES } from "@/domain/cities";

/** The Tamil voice was taught Tamil letters only. Everything else has to be written the way a Tamil speaker says it. */
const ONES = "பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து பதினொன்று பன்னிரண்டு பதிமூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது".split(" ");
const TENS = ["", "", "இருபது", "முப்பது", "நாற்பது", "ஐம்பது", "அறுபது", "எழுபது", "எண்பது", "தொண்ணூறு"];
const TENS_AND = ["", "", "இருபத்தி", "முப்பத்தி", "நாற்பத்தி", "ஐம்பத்தி", "அறுபத்தி", "எழுபத்தி", "எண்பத்தி", "தொண்ணூற்றி"];
const HUNDREDS = ["", "நூறு", "இருநூறு", "முந்நூறு", "நானூறு", "ஐந்நூறு", "அறுநூறு", "எழுநூறு", "எண்ணூறு", "தொள்ளாயிரம்"];
const HUNDREDS_AND = ["", "நூற்றி", "இருநூற்றி", "முந்நூற்றி", "நானூற்றி", "ஐந்நூற்றி", "அறுநூற்றி", "எழுநூற்றி", "எண்ணூற்றி", "தொள்ளாயிரத்தி"];
const THOUSANDS = ["", "ஆயிர", "இரண்டாயிர", "மூவாயிர", "நாலாயிர", "ஐயாயிர", "ஆறாயிர", "ஏழாயிர", "எட்டாயிர", "ஒன்பதாயிர", "பத்தாயிர"];

export function tamilNumber(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return n % 10 ? `${TENS_AND[(n / 10) | 0]} ${ONES[n % 10]}` : TENS[n / 10];
  if (n < 1000) return n % 100 ? `${HUNDREDS_AND[(n / 100) | 0]} ${tamilNumber(n % 100)}` : HUNDREDS[n / 100];
  const big = n < 100_000, unit = big ? 1000 : 100_000, count = Math.floor(n / unit), rest = n % unit;
  const stem = big ? THOUSANDS[count] ?? `${tamilNumber(count)} ஆயிர` : `${count === 1 ? "ஒரு" : tamilNumber(count)} லட்ச`;
  return rest ? `${stem}த்தி ${tamilNumber(rest)}` : `${stem}ம்`;
}

/** "5 50 A M" becomes "காலை ஐந்து ஐம்பது": Tamil names the part of the day, not AM or PM. */
function clock(h: string, m: string | undefined, half: string): string {
  const H = (+h % 12) + (half === "P" ? 12 : 0);
  const part = H < 1 ? "நள்ளிரவு" : H < 4 ? "அதிகாலை" : H < 12 ? "காலை" : H < 16 ? "மதியம்" : H < 19 ? "மாலை" : "இரவு";
  return `${part} ${ONES[+h]}${m ? ` ${m.split(" ").map((d) => tamilNumber(+d)).join(" ")}` : ""}`;
}

const LETTERS: Record<string, string> = Object.fromEntries("A ஏ B பி C சி D டி E இ F எஃப் G ஜி H ஹெச் I ஐ J ஜே K கே L எல் M எம் N என் O ஓ P பி Q க்யூ R ஆர் S எஸ் T டீ U யூ V வி W டபிள்யூ X எக்ஸ் Y ஒய் Z இசட்".split(" ").reduce<[string, string][]>((a, x, i, all) => (i % 2 ? [...a, [all[i - 1], x]] : a), []));

/** English words on sample buses, stops and tickets, as Tamil writes them. */
const WORDS: Record<string, string> = {
  kaveri: "காவேரி", coral: "கோரல்", banyan: "பேனியன்", monsoon: "மான்சூன்", lotus: "லோட்டஸ்", sample: "சாம்பிள்", lines: "லைன்ஸ்", travels: "டிராவல்ஸ்", coaches: "கோச்சஸ்", express: "எக்ஸ்பிரஸ்", roadways: "ரோட்வேஸ்",
  central: "சென்ட்ரல்", bus: "பஸ்", stand: "ஸ்டாண்ட்", station: "ஸ்டேஷன்", railway: "ரயில்வே", highway: "ஹைவே", toll: "டோல்", plaza: "பிளாசா", outer: "அவுட்டர்", ring: "ரிங்", road: "ரோடு", platform: "பிளாட்ஃபார்ம்", main: "மெயின்", entrance: "என்ட்ரன்ஸ்",
  outside: "வெளியே", the: "", east: "கிழக்கு", exit: "வாசல்", service: "சர்வீஸ்", bay: "பே", under: "கீழே", flyover: "மேம்பாலம்", arrivals: "அரைவல்ஸ்",
  hour: "மணி நேரம்", hours: "மணி நேரம்", minute: "நிமிடம்", minutes: "நிமிடங்கள்", rupees: "ரூபாய்", toilet: "கழிப்பறை", charging: "சார்ஜிங்", point: "வசதி", live: "லைவ்", tracking: "டிராக்கிங்", wi: "வை", fi: "ஃபை", water: "தண்ணீர்", bottle: "பாட்டில்", blanket: "போர்வை",
  lower: "கீழ்", upper: "மேல்", berth: "படுக்கை", seat: "இருக்கை", window: "ஜன்னல்", aisle: "நடைபாதை", allow: "அலோ", english: "இங்கிலீஷ்", tamil: "தமிழ்", hindi: "ஹிந்தி", yes: "யெஸ்", no: "நோ", ticket: "டிக்கெட்", demo: "டெமோ", online: "ஆன்லைன்",
  wheelchair: "வீல்சேர்", access: "வசதி", assistance: "உதவி", boarding: "ஏறும்", priority: "முன்னுரிமை", seating: "இருக்கை", audio: "ஆடியோ", announcements: "அறிவிப்புகள்",
  ...Object.fromEntries(CITIES.filter((c) => c.native[1]).flatMap((c) => [[c.name.toLowerCase(), c.native[1]], ...c.aliases.map((a) => [a, c.native[1]])])),
};

/** Common names, whose long and short sounds English spelling does not show. */
const NAMES: Record<string, string> = Object.fromEntries(`asha ஆஷா raman ராமன் ram ராம் rama ராமா raj ராஜ் raja ராஜா rajan ராஜன் rao ராவ் ravi ரவி kumar குமார் karthik கார்த்திக் karthick கார்த்திக் krishna கிருஷ்ணா krishnan கிருஷ்ணன் lakshmi லட்சுமி
  priya பிரியா suhas சுஹாஸ் mohan மோகன் vijay விஜய் ajay அஜய் sanjay சஞ்சய் arun அருண் anand ஆனந்த் anitha அனிதா anita அனிதா kavitha கவிதா sangeetha சங்கீதா saranya சரண்யா divya திவ்யா deepa தீபா deepak தீபக் deepika தீபிகா
  devi தேவி dinesh தினேஷ் ganesh கணேஷ் ganesan கணேசன் gopal கோபால் hari ஹரி harish ஹரீஷ் janani ஜனனி jaya ஜெயா john ஜான் joseph ஜோசப் peter பீட்டர் david டேவிட் mary மேரி kamal கமல் kannan கண்ணன் meena மீனா murugan முருகன் muthu முத்து
  mohammed முகமது muhammad முகமது ahmed அகமது abdul அப்துல் rafi ரஃபி fathima ஃபாத்திமா narayanan நாராயணன் nithya நித்யா nisha நிஷா pooja பூஜா prabhu பிரபு prakash பிரகாஷ் praveen பிரவீன் radha ராதா rahul ராகுல் ramesh ரமேஷ் rajesh ராஜேஷ்
  sakthi சக்தி saravanan சரவணன் sathish சதீஷ் selvam செல்வம் selvi செல்வி senthil செந்தில் shankar சங்கர் sharma சர்மா siva சிவா sivakumar சிவக்குமார் sneha சினேகா sridhar ஸ்ரீதர் srinivasan ஸ்ரீனிவாசன் subramanian சுப்பிரமணியன் suresh சுரேஷ் surya சூர்யா
  swathi சுவாதி tamil தமிழ் uma உமா vasanth வசந்த் venkat வெங்கட் venkatesh வெங்கடேஷ் vidya வித்யா vignesh விக்னேஷ் vikram விக்ரம் vimal விமல் yamini யாமினி reddy ரெட்டி nair நாயர் iyer ஐயர் singh சிங் khan கான் patel படேல் das தாஸ்`.trim().split(/\s+/).reduce<[string, string][]>((a, x, i, all) => (i % 2 ? [...a, [all[i - 1], x]] : a), []));
const OPENING: Record<string, string> = { n: "ந", s: "ச", d: "த" };
const VOWELS: Record<string, [string, string]> = { aa: ["ஆ", "ா"], ai: ["ஐ", "ை"], ay: ["ஏ", "ே"], au: ["ஔ", "ௌ"], ee: ["ஈ", "ீ"], ea: ["ஈ", "ீ"], ei: ["ஏ", "ே"], oo: ["ஊ", "ூ"], ou: ["ஔ", "ௌ"], a: ["அ", ""], e: ["எ", "ெ"], i: ["இ", "ி"], o: ["ஓ", "ோ"], u: ["உ", "ு"] };
const CONSONANTS: Record<string, string> = { ksh: "க்ஷ", tch: "ட்ச", chh: "ச", ck: "க்க", sh: "ஷ", ch: "ச", th: "த", dh: "த", ph: "ஃப", bh: "ப", kh: "க", gh: "க", jh: "ஜ", zh: "ழ", ng: "ங்க", nj: "ஞ்ச", nd: "ந்த", nth: "ந்த", nt: "ண்ட", b: "ப", c: "க", d: "ட", f: "ஃப", g: "க", h: "ஹ", j: "ஜ", k: "க", l: "ல", m: "ம", n: "ன", p: "ப", q: "க", r: "ர", s: "ஸ", t: "ட", v: "வ", w: "வ", x: "க்ஸ", y: "ய", z: "ஸ" };
/** A name nobody listed, sounded out: "Asha Raman" becomes "ஆஷா ராமன்". Only the voice reads this, never the ticket. */
export function inTamilLetters(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  let out = "", open = false, i = 0;
  if (NAMES[w]) return NAMES[w];
  while (i < w.length) {
    // "Jayan" is "ja-yan", not "jay-an".
    const v = [2, 1].map((n) => w.slice(i, i + n)).find((x) => x in VOWELS && !(x === "ay" && /[aeiou]/.test(w[i + 2] ?? "")));
    if (v) {
      const rest = w.slice(i + v.length);
      // A closing "a" is long, and so is an "e" with a single sound after it, as in "Ganesh".
      const long = v === "a" && !rest ? "aa" : v === "e" && /^(?:|(?:sh|th|[^aeiou])(?:|[aeiou].*))$/.test(rest) && rest !== "r" ? "ay" : v;
      out += VOWELS[long][open ? 1 : 0]; open = false; i += v.length; continue;
    }
    // An "h" that only lengthens the vowel before it, as in "John", is not sounded.
    if (w[i] === "h" && !open && i > 0 && !/[aeiou]/.test(w[i + 1] ?? "")) { i++; continue; }
    const c = [3, 2, 1].map((n) => w.slice(i, i + n)).find((x) => x in CONSONANTS)!;
    if (open) out += "்";
    out += i === 0 && c in OPENING ? OPENING[c] : CONSONANTS[c]; open = true; i += c.length;
  }
  return open ? `${out}்` : out;
}

const KNOWN = /[^\u0b80-\u0bff ,.!?;:()'-]/g;

/** The same sentence in letters the voice can read. The words stay those on the screen. */
export function inTamil(text: string): string {
  return text.normalize("NFC").replace(/[\u200b-\u200d]/g, "").replace(/[\u0be6-\u0bef]/g, (d) => String(d.charCodeAt(0) - 0x0be6)).replace(/ஶ/g, "ஷ")
    .replace(/\bBus ?X(?:,? A ?I\b-?)?/gi, (m) => (/A ?I-?$/i.test(m) ? "பஸ் எக்ஸ் ஏஐ" : "பஸ் எக்ஸ்")).replace(/பி\.என்\.ஆர்/g, "பி என் ஆர்")
    .replace(/\b(1[0-2]|[1-9])(?:[ :]([0-5]?\d|0 \d))? ?([AP]) ?M\b( மணி)?/g, (_, h, m, half, hour = "") => `${clock(h, m, half)}${hour || (m ? "" : " மணி")}`)
    .replace(/(\d+) ?%/g, "$1 சதவீதம்").replace(/(\d),(?=\d{2,3}\b)/g, "$1").replace(/(\d)\.(\d+)/g, (_, a, b) => `${a} புள்ளி ${[...b].join(" ")}`)
    // A telephone number is read out digit by digit.
    .replace(/\d+/g, (d) => ` ${d.length > 6 || (d.length > 1 && d[0] === "0") ? [...d].map((x) => ONES[+x]).join(" ") : tamilNumber(+d)} `)
    .replace(/[A-Za-z]+/g, (w) => ` ${(w.length === 1 ? LETTERS[w.toUpperCase()] : WORDS[w.toLowerCase()]) ?? inTamilLetters(w)} `)
    .replace(/[–—/&+]/g, ", ").replace(KNOWN, " ").replace(/\s+/g, " ").replace(/ (?=[,.!?;:])/g, "").replace(/([,.])(?:[,.])+/g, "$1").trim();
}
