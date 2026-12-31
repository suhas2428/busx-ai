import { describe, expect, it } from "vitest";
import { ActionSchema, type ActionInput } from "@/conversation/context";
import { PHRASES } from "@/conversation/phrases";
import { parseRules, soundsLikeNumber } from "@/conversation/nlu/rules";
import { guessCity } from "@/domain/cities";
import { db } from "@/lib/db";
import { converse, openJourney } from "@/server/conversation";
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
