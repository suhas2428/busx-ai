/** Records the sentences the assistant says most often, so they play at once. Run after changing a Tamil phrase: npm run voice:clips */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { PHRASES, say } from "@/conversation/phrases";
import { CITIES, cityName } from "@/domain/cities";
import { formatDate, formatTime } from "@/domain/format";
import { sayTamil, toWav } from "@/server/voice/tamil";
import { clipName } from "@/voice/clips";
import { sentences, speakable } from "@/voice/speakable";

const DIR = "public/voice/ta", both = new Map<string, string>(), female = new Map<string, string>();
const put = (to: Map<string, string>, text: string) => { for (const s of sentences(speakable(text, "ta"))) if (!/\{/.test(s) && !both.has(clipName(s))) to.set(clipName(s), s); };
const add = (text: string) => put(both, text), trip = (text: string) => put(female, text);
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const clock = (min: number) => formatTime(new Date(Date.UTC(2026, 0, 1, 0, min - 330)), "ta");

// Short openings such as "Done." are also said on their own, while the rest is being made.
for (const p of Object.values(PHRASES.ta!)) { add(p); for (const s of speakable(p, "ta").split(/(?<=[.!?])\s+/)) add(s); }
const towns = [...new Set(CITIES.map((c) => cityName(c.id, "ta")))];
for (const city of towns) add(say("ta", "didYouMean", { city }));
// The trips people ask for most. Any other pair is spoken by the server.
const hubs = ["chennai", "bengaluru", "madurai", "coimbatore", "tiruchirappalli", "salem", "hyderabad", "kochi"].map((c) => cityName(c, "ta"));
for (const from of hubs) for (const to of hubs) if (from !== to) { add(say("ta", "confirmRoute", { from, to })); trip(`${from} முதல் ${to} வரை,`); }
for (const n of upTo(7)) add(say("ta", "found", { n }));
for (const i of upTo(6)) add(say("ta", "askName", { i }));
for (const operator of ["Kaveri Sample Lines", "Coral Sample Travels", "Banyan Sample Coaches", "Monsoon Sample Express", "Lotus Sample Roadways"]) { add(say("ta", "askBoard", { operator, points: "" })); trip(`${operator},`); for (const i of upTo(4)) add(`தேர்வு ${i}: ${operator}.`); for (const i of [5, 6, 7]) trip(`தேர்வு ${i}: ${operator}.`); }
for (const t of ["AC sleeper", "Non-AC sleeper", "AC semi-sleeper", "Non-AC semi-sleeper", "AC seater", "Non-AC seater"]) add(`${t}.`);

// The sample timetable, which prisma/seed.ts keeps to steps of five minutes and ten rupees.
for (let m = 0; m < 1440; m += 5) { trip(clock(m)); trip(`புறப்பாடு ${clock(m)},`); trip(`வருகை ${clock(m)}.`); }
for (let f = 150; f <= 2700; f += 10) if (f <= 1300 || f % 50 === 0) trip(`கட்டணம் ${f} ரூபாய்.`);
for (const c of CITIES) for (const [i, j, place] of [[1, 3, "Central Bus Stand"], [2, 2, "Railway Station"], [3, 0, "Highway Toll Plaza"], [0, 1, "Outer Ring Road"]] as const) {
  const stop = `${c.name} ${place}`;
  for (const n of new Set([i, j])) if (n) trip(`${n}, ${stop},`);
  if (i) trip(`ஏறும் இடம் ${stop},`); if (j) trip(`இறங்கும் இடம் ${stop},`);
}
for (const s of [...upTo(10).flatMap((r) => [..."ABCD"].map((l) => `${r}${l}`)), ...[..."LU"].flatMap((d) => upTo(18).map((n) => `${d}${n}`))]) { trip(say("ta", "seatPicked", { seat: s })); trip(say("ta", "confirmSeats", { seats: s })); trip(say("ta", "seatAns", { seats: s })); }
for (let d = 0; d < 366; d++) { const [week, day] = formatDate(new Date(Date.UTC(2028, 0, 1 + d)).toISOString().slice(0, 10), "ta").split(/,\s*/); trip(`${day},`); if (d < 7) { trip(`${week},`); trip(`அதாவது ${week},`); } }
for (const y of [2026, 2027, 2028, 2029, 2030]) trip(`${y}.`);

for (const n of both.keys()) female.delete(n);
mkdirSync(DIR, { recursive: true });
const wanted = new Set([...[...both.keys()].flatMap((n) => [`${n}-f.mp3`, `${n}-m.mp3`]), ...[...female.keys()].map((n) => `${n}-f.mp3`)]);
for (const f of readdirSync(DIR)) if (f.endsWith(".mp3") && !wanted.has(f)) rmSync(`${DIR}/${f}`);
writeFileSync("src/voice/clips.json", JSON.stringify({ both: [...both.keys()].sort(), female: [...female.keys()].sort() }) + "\n");
const [part, parts] = (process.argv[2] ?? "0/1").split("/").map(Number);
let made = 0;
for (const [i, [name, text]] of [...both, ...female].entries()) if (i % parts === part) for (const g of ["female", "male"] as const) {
  const file = `${DIR}/${name}-${g[0]}.mp3`;
  if (!wanted.has(`${name}-${g[0]}.mp3`) || existsSync(file)) continue;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "-", "-c:a", "libmp3lame", "-b:a", "48k", "-ac", "1", "-map_metadata", "-1", file], { input: toWav(await sayTamil(text, g)) });
  made++;
}
console.log(`${both.size} sentences by both speakers, ${female.size} by the woman, ${made} new recordings`);
