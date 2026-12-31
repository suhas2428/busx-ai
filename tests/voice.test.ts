import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActionSchema, type ActionInput } from "@/conversation/context";
import { PHRASES } from "@/conversation/phrases";
import { backToEnglish } from "@/conversation/nlu/english";
import { normalise } from "@/conversation/nlu/lexicon";
import { parseRules, soundsLikeNumber, spokenDigits } from "@/conversation/nlu/rules";
import { guessCity } from "@/domain/cities";
import { db } from "@/lib/db";
import { converse, openJourney } from "@/server/conversation";
import { inDevanagari } from "@/voice/borrow";
import { SpeechGate } from "@/voice/MicrophoneController";
import { lastQuestion, rankVoices, speakable } from "@/voice/speakable";
import { inDays, newUser } from "./helpers";

const TZ = "Asia/Kolkata";
async function talk() {
  const u = await newUser();
  await openJourney(u.id, TZ, undefined, true);
  const act = (a: ActionInput) => converse(u.id, ActionSchema.parse(a), TZ);
  const hear = (text: string, ...guesses: string[]) => act({ type: "text", text, guesses: [text, ...guesses], spoken: true });
  const say = async (...lines: string[]) => { let r!: Awaited<ReturnType<typeof converse>>; for (const l of lines) r = await hear(l); return r; };
  return { u, act, hear, say };
}
const TRIP = `Chennai to Bengaluru on ${inDays(8)} night for one person`;

describe("pronunciation", () => {
  it.each([
    ["Departure at 10:00 PM, arrival at 6:05 AM.", "Departure at 10 P M, arrival at 6 oh 5 A M."], ["Non-AC sleeper. Fare 1,250 rupees.", "non A C sleeper. Fare 1250 rupees."],
    ["Seat L5 is available.", "Seat L 5 is available."], ["Your seat is 12A.", "Your seat is 12 A."], ["9 8 7 6 5 4 3 2 1 0", "9 8 7 6 5, 4 3 2 1 0"], ["The journey takes 6 hr 30 min.", "The journey takes 6 hours 30 minutes."], ["₹900", "900 rupees"],
  ])("%s", (t, want) => expect(speakable(t, "en")).toBe(want));
  it("writes bus words in the script of the voice", () => { expect(speakable("Non-AC semi-sleeper", "ta")).toBe("நான் ஏசி செமி ஸ்லீப்பர்"); expect(speakable("AC sleeper", "hi")).toBe("एसी स्लीपर"); });
  it("prefers a clear Indian voice, unless the passenger chose one", () => {
    const v = (name: string, lang: string) => ({ name, lang, localService: true });
    const all = [v("eSpeak English India", "en-IN"), v("Google US English", "en-US"), v("Microsoft Ravi", "en-IN"), v("Microsoft Neerja Online (Natural)", "en_IN"), v("Zarvox", "en-US")];
    expect(rankVoices(all, "en-IN", "female").map((x) => x.name)).toEqual(["Microsoft Neerja Online (Natural)", "Microsoft Ravi", "Google US English", "eSpeak English India", "Zarvox"]);
    expect(rankVoices(all, "en-IN", "male", "Google US English")[0].name).toBe("Google US English");
  });
  it("finds the question to ask again", () => expect(lastQuestion("I found 7 buses. Option 1: A. Would you like AC or non-AC?")).toBe("Would you like AC or non-AC?"));
});

describe("mishearing", () => {
  it.each([["chinnai", "chennai"], ["my sore", "mysuru"], ["koimbatoor", "coimbatore"], ["tiru pati", "tirupati"], ["heather bad", "hyderabad"], ["madhurai", "madurai"]])("%s sounds like %s", (t, id) => expect(guessCity(t)).toBe(id));
  it.each(["yes please", "tomorrow evening", "I do not know"])("%s is not a city", (t) => expect(guessCity(t)).toBeNull());
  it("hears number words that recognisers misspell", () => { expect(soundsLikeNumber("to")).toBe("2"); expect(soundsLikeNumber("option for")).toBe("option 4"); expect(soundsLikeNumber("I want to go")).toBe("I want to go"); });
  it("uses the guess that answers the question", async () => {
    const { hear, say } = await talk();
    await say("English", "book a bus");
    let r = await hear("the chain eye", "Chennai"); expect(r.context.source).toBe("chennai"); expect(r.reply.heard).toBe("Chennai");
    r = await hear("bangle or", "bangalore"); expect(r.context.destination).toBe("bengaluru");
    r = await hear("S", "yes"); expect(r.context.routeConfirmed).toBe(true);
    await say(inDays(8), "yes", "night");
    r = await hear("to", "two"); expect(r.context.passengerCount).toBe(2);
  });
  it("repeats what it heard, and reads out the choices", async () => {
    const { say } = await talk();
    await say("English", "book a bus");
    const r = await say("Timbuktu"); expect(r.reply.text).toContain("I heard: Timbuktu."); expect(r.reply.text).toContain("You can say: Chennai, Bengaluru");
  });
  it.each(Object.keys(PHRASES))("%s understands its own spoken commands", (l) => {
    const p = PHRASES[l as "en"]!;
    for (const [k, i] of [["goBack", "back"], ["slower", "slower"], ["faster", "faster"], ["whereAmI", "where"], ["stopWord", "pause"]]) expect(parseRules({ text: p[k], step: "TIME", lang: l as "en", today: "2026-06-10" }).intent, `${l} ${k}`).toBe(i);
    expect(parseRules({ text: p.payNow, step: "PAYMENT", lang: l as "en", today: "2026-06-10" }).intent).toBe("pay");
    // The payment question tells the passenger what to say. Those exact words must be there.
    expect(p.payReady.toLowerCase()).toContain(p.payNow.toLowerCase());
    for (const [k, f] of [["nameWord", "name"], ["ageWord", "age"], ["phoneWord", "phone"]]) expect(parseRules({ text: p[k], step: "PASSENGER", lang: l as "en", today: "2026-06-10" }).field, `${l} ${k}`).toBe(f);
  });
});

describe("booking without seeing the screen", () => {
  it("goes back, says where things stand, and changes speed", async () => {
    const { say } = await talk();
    let r = await say("English", TRIP); expect(r.reply.step).toBe("CONFIRM_ROUTE");
    r = await say("yes", "yes"); expect(r.reply.step).toBe("BUS_TYPE");
    r = await say("where am I"); expect(r.reply.text).toMatch(/So far I have: Chennai, Bengaluru, .*Night/);
    r = await say("slower"); expect(r.reply.effect).toBe("slower"); expect(r.reply.step).toBe("BUS_TYPE");
    r = await say("go back"); expect(r.reply.step).toBe("PASSENGERS");
    r = await say("stop listening"); expect(r.reply.effect).toBe("pause");
  });
  it("books to the end by ear, and only the words pay now approve a payment", async () => {
    const { u, say, hear, act } = await talk();
    let r = await say("English", TRIP, "yes", "yes", "any", "no"); expect(r.reply.step).toBe("RESULTS"); expect(r.reply.text).toContain("sample buses");
    r = await say("option one", "any", "any", "yes"); expect(r.reply.step).toBe("SEATS");
    r = await say("any seat"); expect(r.reply.text).toMatch(/is available/);
    r = await say("yes", "yes"); expect(r.reply.expect).toBe("name");
    r = await say("a s h a space r a o"); expect(r.context.passengers[0].name).toBe("Asha Rao");
    r = await say("thirty two"); if (/Male, female/.test(r.reply.text)) r = await say("female");
    expect(r.reply.expect).toBe("digits");
    r = await say("98765"); expect(r.reply.text).toContain("I heard: 9 8 7 6 5.");
    r = await hear("98765 4321", "98765 43210"); expect(r.reply.text).toContain("Spelled A S H A, R A O.");
    r = await say("no"); expect(r.reply.text).toMatch(/What should I correct/); expect(r.context.passengers[0].name).toBe("Asha Rao");
    r = await say("the age"); expect(r.reply.text).toMatch(/age of Asha Rao/);
    r = await say("33", "yes", "no"); expect(r.reply.step).toBe("SUMMARY");
    r = await say("yes"); expect(r.reply.step).toBe("PAYMENT"); expect(r.reply.text).toMatch(/demo.*The total is \d+ rupees.*pay now/);
    for (const t of ["yes", "how much do I pay", "don't pay now", "I will pay later", "should I pay now", "okay"]) expect((await say(t)).reply.effect, t).toBeUndefined();
    expect((await hear("bay now", "pay now")).reply.effect).toBeUndefined();
    expect((await act({ type: "text", text: "pay now", confidence: 0.2, spoken: true })).reply.effect).toBeUndefined();
    expect((await say("pay now")).reply.effect).toBe("openCheckout");
    expect(await db.payment.count({ where: { booking: { userId: u.id } } })).toBe(0);
  });
});

describe("English said in another script", () => {
  const read = (text: string, lang: string, step = "PREFERENCES") => parseRules({ text, step: step as "TIME", lang: lang as "ta", today: "2026-06-10" });
  it.each([["நோ நீட்", "ta"], ["நோ", "ta"], ["नो नीड", "hi"], ["నో నీడ్", "te"], ["ನೋ ನೀಡ್", "kn"], ["നോ നീഡ്", "ml"], ["নো নিড", "bn"], ["no need", "ta"], ["vendaam", "ta"]])("%s means no", (t, l) => { expect(read(t, l).no).toBe(true); expect(read(t, l).yes).toBeUndefined(); });
  it.each([["எஸ்", "ta"], ["यस", "hi"], ["యస్", "te"], ["ಯೆಸ್", "kn"], ["ইয়েস", "bn"]])("%s means yes", (t, l) => expect(read(t, l).yes).toBe(true));
  it("reads mixed sentences", () => {
    const r = read("சென்னை டு பெங்களூரு டுமாரோ ஈவினிங்", "ta", "SOURCE");
    expect(r.source).toEqual(["chennai"]); expect(r.destination).toEqual(["bengaluru"]); expect(r.date).toBe("2026-06-11"); expect(r.time?.label).toBe("evening");
    expect(read("விண்டோ சீட்", "ta").prefs?.window).toBe(true);
    expect(spokenDigits("நைன் எய்ட் டபுள் செவன்", "ta")).toBe("9877");
  });
  it("leaves the assistant's own phrases alone", () => {
    for (const [l, p] of Object.entries(PHRASES)) if (l !== "en") for (const [k, v] of Object.entries(p!)) for (const w of normalise(v).split(" ")) expect(["yes", "no", "pay now", "cancel", "first", "second", "third", "tomorrow"], `${l} ${k} ${w}`).not.toContain(backToEnglish(w, l as "ta"));
  });
});

describe("a voice for every language", () => {
  it("writes Tamil in Hindi letters, with its soft sounds", () => {
    expect(inDevanagari("வணக்கம்", "ta")).toBe("वणक्कम्"); expect(inDevanagari("எங்கிருந்து", "ta")).toBe("एंगिरुंदु".replace("एं", "एङ्").replace("रुं", "रुन्"));
    expect(inDevanagari("Option 1: 900", "ta")).toBe("Option 1: 900");
  });
  it.each(Object.keys(PHRASES).filter((l) => l !== "en"))("%s has nothing left that a Hindi voice cannot read", (l) => { for (const p of Object.values(PHRASES[l as "ta"]!)) expect(inDevanagari(p, l as "ta").replace(/[\u0900-\u097f\u0020-\u007e\u2010-\u203a₹]/g, "")).toBe(""); });
  it("tells a voice from a steady engine", () => {
    const engine = new SpeechGate(); expect(Array.from({ length: 60 }, (_, i) => engine.hears(0.06 + (i % 3) * 0.01)).some(Boolean)).toBe(false);
    expect([0.25, 0.3, 0.28].map((x) => engine.hears(x))).toEqual([false, true, true]);
    const quiet = new SpeechGate(); quiet.hears(0.002); expect(quiet.hears(0.2)).toBe(false); expect(quiet.hears(0.002)).toBe(false); quiet.hears(0.05); expect(quiet.hears(0.05)).toBe(true);
  });
});

describe("Whisper", () => {
  const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
  const calls: { model: string; url: string; body: { providerOptions?: { openai: Record<string, unknown> }; text?: string; voice?: string; language?: string }; auth: string | null }[] = [];
  const answer = (by: Record<string, () => Response>) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const h = new Headers(init.headers), model = h.get("ai-model-id")!;
    calls.push({ model, url, body: JSON.parse(init.body as string), auth: h.get("authorization") });
    return by[model]();
  }));
  let w: typeof import("@/server/voice/whisper");
  beforeEach(async () => { calls.length = 0; await db.serviceHealth.deleteMany({ where: { service: { startsWith: "voice-" } } }); vi.resetModules(); vi.stubEnv("AI_GATEWAY_API_KEY", "test-key"); w = await import("@/server/voice/whisper"); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("asks two listeners and offers both answers", async () => {
    answer({ "openai/whisper-1": () => reply({ text: "நோ நீட்" }), "openai/gpt-transcribe": () => reply({ text: "No need." }) });
    expect(await w.whisper.transcribe("UklGRg==", "ta")).toEqual(["நோ நீட்", "No need."]);
    const first = calls.find((c) => c.model === "openai/whisper-1")!;
    expect(first.url).toBe("https://ai-gateway.vercel.sh/v4/ai/transcription-model"); expect(first.auth).toBe("Bearer test-key");
    expect(first.body.providerOptions!.openai).toMatchObject({ language: "ta", temperature: 0 }); expect(first.body.providerOptions!.openai.prompt).toContain("சென்னை");
  });
  it("does not assume a language that has not been chosen", async () => {
    answer({ "openai/whisper-1": () => reply({ text: "தமிழ்" }), "openai/gpt-transcribe": () => reply({ text: "Tamil" }) });
    await w.whisper.transcribe("UklGRg==", "en", true);
    for (const c of calls) expect(Object.keys(c.body.providerOptions!.openai)).not.toEqual(expect.arrayContaining(["language"]));
  });
  it("hears nothing in silence", async () => {
    answer({ "openai/whisper-1": () => reply({ text: "Thank you for watching!" }), "openai/gpt-transcribe": () => reply({ text: "" }) });
    expect(await w.whisper.transcribe("UklGRg==", "en")).toEqual([]);
    expect(w.heardNothing(w.hint("ta").slice(0, 60), w.hint("ta"))).toBe(true);
    for (const t of ["no", "yes", "Chennai", "you choose", "சென்னை"]) expect(w.heardNothing(t, w.hint("ta")), t).toBe(false);
  });
  it("goes on with one listener, and steps aside when the account is refused", async () => {
    answer({ "openai/whisper-1": () => reply({ error: "x" }, 500), "openai/gpt-transcribe": () => reply({ text: "yes" }) });
    expect(await w.whisper.transcribe("UklGRg==", "en")).toEqual(["yes"]);
    expect(await w.whisper.supports("asr", "ta")).toBe(true);
    answer({ "openai/whisper-1": () => reply({}, 402), "openai/gpt-transcribe": () => reply({}, 402) });
    await expect(w.whisper.transcribe("UklGRg==", "en")).rejects.toMatchObject({ status: 503 });
    expect(await w.whisper.supports("asr", "ta")).toBe(false);
    await vi.waitFor(async () => expect(await db.serviceHealth.count({ where: { service: "voice-whisper-1", ok: false } })).toBe(1));
    // Another server knows at once, for every language it is asked about.
    vi.resetModules(); const other = await import("@/server/voice/whisper");
    expect(await Promise.all((["en", "ta", "hi"] as const).map((l) => other.whisper.supports("asr", l)))).toEqual([false, false, false]);
    answer({ "google/gemini-3.8-flash-lite-tts": () => reply({ audio: "UklGRg==" }) });
    await other.recheck(); expect(await other.whisper.supports("asr", "ta")).toBe(true);
  });
  it("speaks in the right language, and keeps only sentences that hold nothing personal", async () => {
    answer({ "google/gemini-3.8-flash-lite-tts": () => reply({ audio: "UklGRg==" }) });
    const fixed = PHRASES.ta!.askFrom;
    await w.whisper.synthesize(fixed, "ta", "female"); await w.whisper.synthesize(fixed, "ta", "female"); expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ text: fixed, language: "ta-IN", voice: "Kore" });
    await w.whisper.synthesize("Asha Rao", "ta", "female"); await w.whisper.synthesize("Asha Rao", "ta", "female"); expect(calls).toHaveLength(3);
  });
});
