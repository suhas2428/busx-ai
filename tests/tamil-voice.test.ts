import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PHRASES, say } from "@/conversation/phrases";
import { CITIES, cityName } from "@/domain/cities";
import { speechFor } from "@/server/voice";
import { sayTamil, toWav } from "@/server/voice/tamil";
import { inTamil, inTamilLetters, tamilNumber } from "@/server/voice/tamil/text";
import { breaths, clipName, hasClip } from "@/voice/clips";
import { sentences, speakable } from "@/voice/speakable";

const spoken = (t: string) => inTamil(speakable(t, "ta"));

describe("writing for the Tamil voice", () => {
  it.each([[0, "பூஜ்ஜியம்"], [14, "பதினான்கு"], [20, "இருபது"], [35, "முப்பத்தி ஐந்து"], [99, "தொண்ணூற்றி ஒன்பது"], [100, "நூறு"], [480, "நானூற்றி எண்பது"], [900, "தொள்ளாயிரம்"], [1000, "ஆயிரம்"], [1250, "ஆயிரத்தி இருநூற்றி ஐம்பது"], [2027, "இரண்டாயிரத்தி இருபத்தி ஏழு"], [100000, "ஒரு லட்சம்"]])("says %i", (n, words) => expect(tamilNumber(n)).toBe(words));
  it.each([["5:50 AM", "காலை ஐந்து ஐம்பது"], ["12:30 PM", "மதியம் பன்னிரண்டு முப்பது"], ["12:15 AM", "நள்ளிரவு பன்னிரண்டு பதினைந்து"], ["9:05 PM", "இரவு ஒன்பது பூஜ்ஜியம் ஐந்து"], ["10:00 PM", "இரவு பத்து மணி"], ["6:00 PM மணிக்கு", "மாலை ஆறு மணிக்கு"]])("says the time %s", (t, words) => expect(spoken(t)).toBe(words));
  it("says fares, seats, telephone numbers and the PNR", () => {
    expect(spoken("கட்டணம் ₹1,250 ரூபாய்.")).toBe("கட்டணம் ஆயிரத்தி இருநூற்றி ஐம்பது ரூபாய்.");
    expect(spoken("இருக்கை 1A, L5")).toBe("இருக்கை ஒன்று ஏ, எல் ஐந்து");
    expect(spoken("9876543210")).toBe("ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்ஜியம்");
    expect(spoken("PNR DEMOVD7C3V")).not.toMatch(/[A-Za-z0-9]/);
  });
  it("says names and English words in Tamil letters", () => {
    expect(spoken("Chennai Central Bus Stand")).toBe("சென்னை சென்ட்ரல் பஸ் ஸ்டாண்ட்"); expect(spoken("BUSX AI-க்கு")).toBe("பஸ் எக்ஸ் ஏஐக்கு");
    expect(inTamilLetters("Suhas")).toBe("சுஹாஸ்"); expect(inTamilLetters("Hemalatha")).toBe("ஹேமலதா");
    for (const c of CITIES) expect(spoken(c.name)).toBe(cityName(c.id, "ta"));
  });
  it("breaks a sentence where it is recorded or at its commas, and loses no word", () => {
    const t = "நான் குறித்தது: Asha Raman, 34, 9 8 7 6 5, 4 3 2 1 0."; expect(breaths(t, "female").length).toBeGreaterThan(1); expect(breaths(t, "male").join(" ")).toBe(t);
    for (const [line, parts] of [["புறப்பாடு 5:50 AM, வருகை 2:50 PM.", 2], ["1, Chennai Central Bus Stand, 5:50 AM.", 2], ["கட்டணம் 480 ரூபாய்.", 1], ["ஏறும் இடம் Madurai Railway Station, 2:35 PM.", 2], ["இருக்கை L5 தேர்ந்தெடுக்கப்பட்டது.", 1], ["அதாவது சனி, 2 ஜனவரி, 2027.", 3], ["சென்னை முதல் மதுரை வரை, சனி, 2 ஜனவரி, 2027.", 4]] as const) {
      const b = breaths(speakable(line, "ta"), "female"); expect(b, line).toHaveLength(parts); for (const x of b) expect(hasClip(x), x).toBe(true);
    }
  });
  it("leaves nothing the voice cannot read", () => {
    for (const [k, p] of Object.entries(PHRASES.ta!)) expect(spoken(p.replace(/\{\w+\}/g, "Kaveri 12 L5")).replace(/[\u0b80-\u0bff ,.!?;:()'-]/g, ""), k).toBe("");
  });
});

describe("the Tamil voice", () => {
  it("is used for Tamil only", async () => { expect((await speechFor("tts", "ta"))?.name).toMatch(/AI4Bharat/); expect(await speechFor("tts", "en")).toBeNull(); });
  it("makes sound as long as the sentence, loud enough and not clipped", { timeout: 30_000 }, async () => {
    const short = await sayTamil("இது சரியா?", "female"), long = await sayTamil("நீங்கள் சென்னை நகரிலிருந்து மதுரை நகருக்குப் பயணம் செய்கிறீர்கள்.", "male");
    expect(short.length / 22050).toBeGreaterThan(0.6); expect(long.length).toBeGreaterThan(short.length * 2);
    const wav = toWav(long), x = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length));
    const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) / 32768;
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF"); expect(peak).toBeLessThan(32_767); expect(rms).toBeGreaterThan(0.1);
  });
  it("has a recording of every fixed Tamil sentence, by both speakers", () => {
    for (const [k, p] of Object.entries(PHRASES.ta!)) for (const s of sentences(speakable(p, "ta"))) if (!s.includes("{")) {
      expect(hasClip(s), `${k}: run npm run voice:clips`).toBe(true);
      for (const g of "fm") expect(existsSync(`public/voice/ta/${clipName(s)}-${g}.mp3`), `${k} ${g}`).toBe(true);
    }
    expect(hasClip(say("ta", "confirmRoute", { from: "சென்னை", to: "மதுரை" }).split(/(?<=\.) /)[0])).toBe(true);
    expect(hasClip("பயணி Asha Raman.")).toBe(false);
  });
});
