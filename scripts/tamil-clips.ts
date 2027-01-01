/** Records the sentences the assistant says most often, so they play at once. Run after changing a Tamil phrase: npm run voice:clips */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { PHRASES, say } from "@/conversation/phrases";
import { CITIES, cityName } from "@/domain/cities";
import { sayTamil, toWav } from "@/server/voice/tamil";
import { clipName } from "@/voice/clips";
import { sentences, speakable } from "@/voice/speakable";

const DIR = "public/voice/ta", found = new Map<string, string>();
const add = (text: string) => { for (const s of sentences(speakable(text, "ta"))) if (!/\{/.test(s)) found.set(clipName(s), s); };
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

for (const p of Object.values(PHRASES.ta!)) { add(p); for (const s of sentences(speakable(p, "ta"))) add(s); }
const towns = [...new Set(CITIES.map((c) => cityName(c.id, "ta")))];
for (const city of towns) add(say("ta", "didYouMean", { city }));
// The trips people ask for most. Any other pair is spoken by the server.
const hubs = ["chennai", "bengaluru", "madurai", "coimbatore", "tiruchirappalli", "salem", "hyderabad", "kochi"].map((c) => cityName(c, "ta"));
for (const from of hubs) for (const to of hubs) if (from !== to) add(say("ta", "confirmRoute", { from, to }));
for (const n of upTo(7)) add(say("ta", "found", { n }));
for (const i of upTo(6)) add(say("ta", "askName", { i }));
for (const operator of ["Kaveri Sample Lines", "Coral Sample Travels", "Banyan Sample Coaches", "Monsoon Sample Express", "Lotus Sample Roadways"]) { add(say("ta", "askBoard", { operator, points: "" })); for (const i of upTo(4)) add(`தேர்வு ${i}: ${operator}.`); }
for (const t of ["AC sleeper", "Non-AC sleeper", "AC semi-sleeper", "Non-AC semi-sleeper", "AC seater", "Non-AC seater"]) add(`${t}.`);

mkdirSync(DIR, { recursive: true });
const wanted = new Set([...found.keys()].flatMap((n) => [`${n}-f.mp3`, `${n}-m.mp3`]));
for (const f of readdirSync(DIR)) if (f.endsWith(".mp3") && !wanted.has(f)) rmSync(`${DIR}/${f}`);
const [part, parts] = (process.argv[2] ?? "0/1").split("/").map(Number);
let made = 0;
for (const [i, [name, text]] of [...found].entries()) if (i % parts === part) for (const g of ["female", "male"] as const) {
  const file = `${DIR}/${name}-${g[0]}.mp3`;
  if (existsSync(file)) continue;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "-", "-c:a", "libmp3lame", "-b:a", "48k", "-ac", "1", "-map_metadata", "-1", file], { input: toWav(await sayTamil(text, g)) });
  made++;
}
writeFileSync("src/voice/clips.json", JSON.stringify([...found.keys()].sort()) + "\n");
console.log(`${found.size} sentences, ${made} new recordings`);
