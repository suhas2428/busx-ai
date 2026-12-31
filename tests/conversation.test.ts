import { describe, expect, it } from "vitest";
import { converse, openJourney } from "@/server/conversation";
import { PHRASES } from "@/conversation/phrases";
import { parseRules } from "@/conversation/nlu/rules";
import { addDays, parseDate } from "@/conversation/nlu/dates";
import { normalise, lexicon } from "@/conversation/nlu/lexicon";
import type { ActionInput } from "@/conversation/context";
import { ActionSchema } from "@/conversation/context";
import { db } from "@/lib/db";
import { freeSeats, inDays, newUser, pay, status } from "./helpers";

const TZ = "Asia/Kolkata";
async function talk() {
  const u = await newUser();
  await openJourney(u.id, TZ, undefined, true);
  const act = (a: ActionInput) => converse(u.id, ActionSchema.parse(a), TZ);
  const say = async (...lines: string[]) => { let r!: Awaited<ReturnType<typeof converse>>; for (const text of lines) r = await act({ type: "text", text }); return r; };
  return { u, act, say };
}
const nlu = (text: string, step = "START", lang: "en" | "hi" | "ta" | "te" | "kn" | "ml" | "bn" | "mr" | "gu" | "pa" = "en") => parseRules({ text, step, lang, today: "2026-06-10" });

describe("phrases", () => {
  const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  it.each(Object.keys(PHRASES))("%s has every phrase with the same blanks as English", (l) => {
    const p = PHRASES[l as "en"]!;
    expect(Object.keys(p).sort()).toEqual(Object.keys(PHRASES.en!).sort());
    for (const k of Object.keys(PHRASES.en!)) expect(ph(p[k]), `${l}.${k}`).toBe(ph(PHRASES.en![k]));
  });
});

describe("understanding", () => {
  // 10 June 2026 is a Wednesday.
  const d = (t: string, lang: "en" | "hi" | "ta" = "en") => parseDate(normalise(t), "2026-06-10", lexicon(lang), true);
  it.each([
    ["today", "2026-06-10"], ["Tomorrow", "2026-06-11"], ["day after tomorrow", "2026-06-12"], ["Friday", "2026-06-12"], ["next Friday", "2026-06-19"], ["next Monday", "2026-06-15"],
    ["15 June 2026", "2026-06-15"], ["june 15th", "2026-06-15"], ["15/06/2026", "2026-06-15"], ["the 5th", "2026-07-05"], ["5 June", "2027-06-05"], ["31 June", undefined], ["Wednesday", "2026-06-17"],
  ])("%s", (t, want) => expect(d(t)).toBe(want));
  it("reads dates in Hindi and Tamil", () => {
    expect(d("कल", "hi")).toBe("2026-06-11"); expect(d("परसों", "hi")).toBe("2026-06-12"); expect(d("15 जून", "hi")).toBe("2026-06-15");
    expect(d("நாளை", "ta")).toBe("2026-06-11"); expect(d("வெள்ளிக்கிழமை", "ta")).toBe("2026-06-12");
  });
  it.each([
    ["I want to go from Chennai to Bangalore tomorrow", "en", "chennai", "bengaluru"], ["Chennai to Hyderabad", "en", "chennai", "hyderabad"], ["going to Madurai from Madras", "en", "chennai", "madurai"],
    ["चेन्नई से बेंगलुरु जाना है", "hi", "chennai", "bengaluru"], ["சென்னையிலிருந்து பெங்களூருக்கு", "ta", "chennai", "bengaluru"], ["హైదరాబాద్ నుండి చెన్నైకి", "te", "hyderabad", "chennai"],
    ["ಬೆಂಗಳೂರಿನಿಂದ ಚೆನ್ನೈಗೆ", "kn", "bengaluru", "chennai"], ["ചെന്നൈയിൽ നിന്ന് ബെംഗളൂരുവിലേക്ക്", "ml", "chennai", "bengaluru"], ["চেন্নাই থেকে হায়দ্রাবাদ", "bn", "chennai", "hyderabad"],
    ["मुंबईहून पुण्याला", "mr", "mumbai", "pune"], ["મુંબઈથી પુણે", "gu", "mumbai", "pune"], ["ਦਿੱਲੀ ਤੋਂ ਜੈਪੁਰ", "pa", "delhi", "jaipur"],
  ] as const)("route: %s", (t, lang, from, to) => { const n = nlu(t, "SOURCE", lang); expect([n.source?.[0], n.destination?.[0]]).toEqual([from, to]); });
  it("tells no from non-AC, and options from dates", () => {
    expect(nlu("non-AC sleeper").busType).toBe("NON_AC_SLEEPER"); expect(nlu("non-AC sleeper").no).toBeUndefined();
    const n = nlu("the 2nd one", "RESULTS"); expect(n.number).toBe(2); expect(n.date).toBeUndefined();
    expect(nlu("I want AC sleeper under 900 rupees").prefs?.maxFarePaise).toBe(90000);
  });
  it.each(["en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa"] as const)("%s understands every time it offers, and yes, no and any", (l) => {
    const p = PHRASES[l]!;
    for (const k of ["early", "morning", "afternoon", "evening", "night", "any"]) expect(nlu(p[k], "TIME", l).time?.label, `${l} ${k}`).toBe(k);
    // The question itself lists the choices, ending in "any time". Passengers repeat those exact words.
    const offered = p.askTime.split("?").slice(1).join("?").replace(/[?]/g, "").split(",").map((x) => x.trim());
    expect(offered.map((o) => nlu(o, "TIME", l).time?.label), l).toEqual(["early", "morning", "afternoon", "evening", "night", "any"]);
    expect(nlu(p.yes, "CONFIRM_ROUTE", l)).toMatchObject({ yes: true }); expect(nlu(p.no, "CONFIRM_ROUTE", l)).toMatchObject({ no: true });
    expect(nlu(p.tomorrow, "DATE", l).date).toBe("2026-06-11"); expect(nlu(p.dayAfter, "DATE", l).date).toBe("2026-06-12"); expect(nlu(p.today, "DATE", l).date).toBe("2026-06-10");
    expect(nlu(p.female, "PASSENGER", l).gender).toBe("female"); expect(nlu(p.male, "PASSENGER", l).gender).toBe("male");
    for (const [k, i] of [["repeat", "repeat"], ["startOver", "restart"], ["more", "more"], ["cheaper", "cheaper"], ["helpWord", "help"], ["payNow", "pay"]]) expect(nlu(p[k], "RESULTS", l).intent, `${l} ${k}`).toBe(i);
    expect(nlu(p.lowerBerth, "SEATS", l).seatKind).toBe("lower"); expect(nlu(p.upperBerth, "SEATS", l).seatKind).toBe("upper");
  });
  it("adds days across a month end", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
});

describe("booking by conversation", () => {
  it("books a trip in English from greeting to confirmed ticket", async () => {
    const { u, act, say } = await talk();
    let r = await say("English");
    expect(r.reply.step).toBe("START");
    r = await say("I want to book a bus ticket"); expect(r.reply.text).toMatch(/travel from/);
    r = await say("Chennai"); expect(r.reply.step).toBe("DESTINATION");
    r = await say("Bangalore"); expect(r.reply.text).toMatch(/from Chennai to Bengaluru/);
    r = await say("yes", "tomorrow"); expect(r.reply.step).toBe("CONFIRM_DATE");
    r = await say("yes", "any time", "one passenger"); expect(r.reply.step).toBe("BUS_TYPE");
    r = await say("any", "no"); expect(r.reply.step).toBe("RESULTS");
    expect(r.view.trips!.length).toBeGreaterThan(3); expect(r.reply.text).toMatch(/Option 1:.*Option 2:/);
    const second = r.context.order[1];
    r = await say("the second one"); expect(r.context.selectedBusId).toBe(second); expect(r.reply.step).toBe("BOARDING");
    r = await say("first", "last"); expect(r.reply.step).toBe("CONFIRM_POINTS");
    r = await say("yes"); expect(r.reply.step).toBe("SEATS");
    const [seat] = await freeSeats(second, 1);
    r = await say(seat); expect(r.context.selectedSeats).toEqual([seat]); expect(r.reply.text).toMatch(/hold this/);
    r = await say("yes"); expect(r.reply.step).toBe("PASSENGER"); expect(await status(r.context.bookingId!)).toBe("SEAT_LOCKED");
    r = await say("My name is asha raman"); expect(r.context.passengers[0].name).toBe("Asha Raman");
    r = await say("thirty four");
    if (/female/i.test(r.reply.text)) r = await say("female");
    r = await say("nine eight seven six five four three two one zero"); expect(r.reply.text).toMatch(/9 8 7 6 5 4 3 2 1 0/);
    r = await say("yes"); expect(r.reply.step).toBe("ASSISTANCE");
    r = await say("no"); expect(r.reply.step).toBe("SUMMARY"); expect(r.reply.text).toMatch(/total is \d+ rupees/);
    expect(await db.payment.count({ where: { bookingId: r.context.bookingId! } })).toBe(0);
    r = await say("yes"); expect(r.reply.step).toBe("PAYMENT");
    // Agreeing to pay by voice opens the payment screen. It never charges anything.
    r = await say("pay now"); expect(r.reply.effect).toBe("openCheckout"); expect(await db.payment.count({ where: { bookingId: r.context.bookingId! } })).toBe(0);
    await pay(r.context.bookingId!, u.id);
    r = await act({ type: "command", name: "refresh" }); expect(r.reply.step).toBe("DONE"); expect(r.reply.text).toMatch(/Congratulations.*PNR/);
    r = await say("when should I reach the bus stop?"); expect(r.reply.text).toMatch(/be at/i);
    r = await say("cancel my booking"); expect(r.reply.text).toMatch(/cancel now/); expect(await status(r.context.bookingId!)).toBe("CONFIRMED");
    r = await say("yes"); expect(r.reply.text).toMatch(/cancelled/); expect(await status(r.context.bookingId!)).not.toBe("CONFIRMED");
    const stored = await db.conversationMessage.findMany({ where: { conversationId: r.id } });
    expect(JSON.stringify(stored)).not.toMatch(/raman|9876543210|9 8 7 6/i);
    expect(JSON.stringify((await db.conversation.findUniqueOrThrow({ where: { id: r.id } })).context)).not.toMatch(/raman|98765/i);
  });

  it("takes everything from one sentence and asks only for what is missing", async () => {
    const { say } = await talk();
    const r = await say("English", "I want to go from Chennai to Bangalore tomorrow evening for two people");
    expect(r.context).toMatchObject({ source: "chennai", destination: "bengaluru", travelDate: inDays(1), passengerCount: 2, departureTimeRange: { label: "evening" } });
    expect(r.reply.step).toBe("CONFIRM_ROUTE");
    expect((await say("yes")).reply.step).toBe("CONFIRM_DATE");
    expect((await say("yes")).reply.step).toBe("BUS_TYPE");
    expect((await say("sleeper")).reply.text).toMatch(/AC or non-AC/);
    expect((await say("AC")).context.busType).toBe("AC_SLEEPER");
  });

  it.each([
    ["hi", "हिंदी", ["बस बुक करनी है", "चेन्नई से बेंगलुरु", "हां", "कल", "हां", "कोई भी", "एक", "कोई भी", "नहीं"], "पहली"],
    ["ta", "தமிழ்", ["பேருந்து முன்பதிவு", "சென்னையிலிருந்து பெங்களூருக்கு", "ஆம்", "நாளை", "ஆம்", "எந்த", "ஒன்று", "எந்த", "இல்லை"], "முதல்"],
  ])("searches and picks a bus in %s", async (code, name, lines, first) => {
    const { act, say } = await talk();
    let r = await say(name); expect(r.context.language).toBe(code);
    r = await act({ type: "command", name: "book" });
    r = await say(...lines.slice(1)); expect(r.reply.step).toBe("RESULTS"); expect(r.reply.textLang).toBe(code); expect(r.view.trips!.length).toBeGreaterThan(0);
    const id = r.context.order[0];
    r = await say(first); expect(r.context.selectedBusId).toBe(id);
  });

  it("changes language in the middle and keeps everything else", async () => {
    const { say } = await talk();
    const r = await say("English", "from Chennai to Hyderabad", "yes", "continue in Tamil");
    expect(r.context).toMatchObject({ language: "ta", source: "chennai", destination: "hyderabad", routeConfirmed: true }); expect(r.reply.step).toBe("DATE");
  });
  it("asks which city when a name is shared, and rejects matching ends", async () => {
    const { say } = await talk();
    let r = await say("English", "book a bus", "Aurangabad"); expect(r.reply.text).toMatch(/more than one place/); expect(r.reply.chips).toHaveLength(2);
    r = await say("the one in Maharashtra"); expect(r.context.source).toMatch(/aurangabad/); expect(r.reply.step).toBe("DESTINATION");
    r = await say("no wait, from Chennai", "Chennai"); expect(r.reply.text).toMatch(/different/); expect(r.context.destination).toBeNull();
  });
  it("corrects an earlier answer without starting again", async () => {
    const { say } = await talk();
    const r = await say("English", "from Chennai to Bangalore", "yes", "tomorrow", "yes", "morning", "two people", "actually I am going to Hyderabad");
    expect(r.context).toMatchObject({ source: "chennai", destination: "hyderabad", passengerCount: 2, routeConfirmed: false, travelDate: inDays(1) }); expect(r.reply.step).toBe("CONFIRM_ROUTE");
  });
  it("does not act on speech it barely heard", async () => {
    const { act, say } = await talk();
    await say("English", "book a bus");
    const r = await act({ type: "text", text: "Chennai", confidence: 0.2 }); expect(r.context.source).toBeNull(); expect(r.reply.text).toBe("Did you mean Chennai?");
  });
  it("refuses dates in the past or too far away", async () => {
    const { say } = await talk();
    const r = await say("English", "from Chennai to Bangalore", "yes", "15 June 2020"); expect(r.reply.text).toMatch(/up to \d+ days/); expect(r.context.travelDate).toBeNull();
  });

  const search = (o = {}) => ({ type: "search" as const, source: "chennai", destination: "bengaluru", date: inDays(20), time: "any" as const, passengers: 1, busType: "ANY" as const, preferences: {}, ...o });
  it("filters by type, budget, time and accessibility, using only confirmed facilities", async () => {
    const { act } = await talk();
    const all = (await act(search())).view.trips!;
    let r = await act(search({ busType: "AC_SLEEPER", time: "night" })); expect(r.view.trips!.length).toBeLessThan(all.length); expect(r.view.trips!.every((t) => t.type === "AC_SLEEPER")).toBe(true);
    r = await act(search({ preferences: { accessible: true } })); expect(r.view.trips!.every((t) => t.accessibility.includes("wheelchair_access"))).toBe(true);
    r = await act(search({ preferences: { maxFarePaise: 100 } })); expect(r.view.trips).toEqual([]); expect(r.reply.text).toMatch(/no buses/);
  });
  it("cannot choose a bus that was not offered, or a taken seat", async () => {
    const a = await talk(), b = await talk();
    await a.act(search()); let r = await a.act({ type: "selectTrip", tripId: "made-up~2026-01-01" }); expect(r.context.selectedBusId).toBeNull();
    const start = async (t: typeof a) => { const x = await t.act(search({ date: inDays(21) })); const id = x.context.order[0]; const y = await t.act({ type: "selectTrip", tripId: id }); await t.act({ type: "setPoints", boarding: y.view.trip!.boardingPoints[0].id, dropping: y.view.trip!.droppingPoints[0].id, confirm: true }); return id; };
    const id = await start(a); await start(b);
    const [seat] = await freeSeats(id, 1);
    await a.act({ type: "toggleSeat", seat }); await b.act({ type: "toggleSeat", seat });
    r = await a.act({ type: "holdSeats" }); expect(r.context.seatsHeld).toBe(true); expect(r.view.seats!.find((s) => s.number === seat)!.state).toBe("available");
    r = await b.act({ type: "holdSeats" }); expect(r.context.seatsHeld).toBe(false); expect(r.reply.step).toBe("SEATS"); expect(r.context.selectedSeats).toEqual([]);
    // An expired hold is explained and the seats can be chosen again.
    const h = await a.act({ type: "command", name: "refresh" });
    await db.booking.update({ where: { id: h.context.bookingId! }, data: { lockExpiresAt: new Date(Date.now() - 1000) } });
    await db.seatLock.updateMany({ where: { bookingId: h.context.bookingId! }, data: { expiresAt: new Date(Date.now() - 1000) } });
    r = await a.act({ type: "command", name: "refresh" }); expect(r.reply.text).toMatch(/time to hold/); expect(r.reply.step).toBe("SEATS");
    await a.act({ type: "toggleSeat", seat }); r = await a.act({ type: "holdSeats" }); expect(r.context.seatsHeld).toBe(true);
    // Leaving frees the seat straight away.
    await a.act({ type: "command", name: "restart" }); expect((await freeSeats(id, 60))).toContain(seat);
  });
});

