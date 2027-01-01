import { city, cityName, findCities } from "@/domain/cities";
import { language, LANGUAGES, type LanguageCode } from "@/domain/languages";
import { AMENITY_LABEL, BUS_TYPE_LABEL, FACILITY_LABEL, duration, formatDate, formatTime, minutesOfDay } from "@/domain/format";
import { inRange, TIME_RANGES, type PassengerInput, type SeatInfo, type Trip, type TripPreferences } from "@/domain/types";
import { AppError } from "@/lib/errors";
import type { BookingView } from "@/server/booking/view";
import { normalisePhone } from "@/server/booking/validation";
import { clearSearch, clearSelection, missingField, newContext, stepOf, type Action, type BookingContext, type Chip, type Reply, type Step } from "./context";
import { daysBetween } from "./nlu/dates";
import { backToEnglish } from "./nlu/english";
import { lexicon, normalise } from "./nlu/lexicon";
import { parseNumber, parseRules, soundsLikeNumber, spokenDigits } from "./nlu/rules";
import type { Nlu } from "./nlu/types";
import { say, type Vars } from "./phrases";

/** Server actions the engine may ask for. The language model has no access to any of them. */
export interface EngineDeps {
  today: string;
  windowDays: number;
  understand(text: string, step: Step, c: BookingContext): Promise<Nlu>;
  search(q: { sourceId: string; destinationId: string; date: string; passengers: number }): Promise<Trip[]>;
  getTrip(id: string): Promise<Trip | null>;
  getSeats(id: string): Promise<SeatInfo[]>;
  selectTrip(tripId: string): Promise<{ bookingId: string; trip: Trip }>;
  setPoints(bookingId: string, boarding: string, dropping: string): Promise<void>;
  hold(bookingId: string, seats: string[]): Promise<{ expiresAt: Date }>;
  release(bookingId: string): Promise<void>;
  savePassengers(bookingId: string, p: PassengerInput[]): Promise<void>;
  booking(id: string): Promise<BookingView>;
  /** The passenger's soonest upcoming confirmed booking. */
  upcoming(): Promise<BookingView | null>;
  cancelQuote(id: string): Promise<{ refundPaise: number; chargePaise: number }>;
  cancel(id: string, refundPaise: number): Promise<void>;
}

const rupee = (p: number) => String(Math.round(p / 100));
const letters = (s: string) => s.split("").join(" ");
/** English in another script counts as approval only when "pay now" is all that was said. */
function clear(text: string, lang: LanguageCode) { const t = normalise(text), en = backToEnglish(t, lang); return en === t || /^(?:(?:yes|okay) )?pay(?: now)?$/.test(en); }
/** An explicit "pay now". A question about the price, or a refusal that contains the word "pay", is not one. */
const approves = (text: string, n: Nlu, lang: LanguageCode) => clear(text, lang) && n.intent === "pay" && !n.no && text.trim().split(/\s+/).length <= 6 && !/\?|\b(?:how|what|when|why|which|who|much|should|can|could|if|not|never|later|after|before|don'?t|won'?t|wait|stop|cancel)\b/i.test(text);

export class ConversationManager {
  private out: string[] = [];
  private effect: Reply["effect"];
  private chips: Chip[] | null = null;
  constructor(public c: BookingContext, private d: EngineDeps) {}

  private get lang() { return this.c.language; }
  private t(key: string, v?: Vars) { return say(this.lang, key, v); }
  private add(key: string, v?: Vars) { this.out.push(this.t(key, v)); }

  async open(): Promise<Reply> {
    this.add("greet");
    if (!this.c.languageSet) this.add("askLanguage");
    return this.finish();
  }

  /** What was heard, when the answer was spoken. Repeated back if it could not be used, because a blind passenger cannot read it. */
  private heard: string | null = null;
  private used: string | undefined;
  private missed = false;

  async handle(a: Action): Promise<Reply> {
    await this.checkHold();
    try {
      if (a.type === "text") {
        const text = await this.bestGuess([a.text, ...(a.guesses ?? [])]);
        if (a.spoken) this.heard = text;
        if (text !== a.text) this.used = text;
        await this.onText(text, a.confidence);
      } else await this.onAction(a);
    } catch (e) {
      // Expected problems, such as a seat just taken, are explained and the question is asked again.
      if (!(e instanceof AppError) || e.status >= 500) throw e;
      this.out = [e.message];
      if (e.code === "SEAT_TAKEN" || e.code === "BOOKING_EXPIRED") { this.c.selectedSeats = []; this.c.seatsHeld = false; this.c.pending = null; }
      if (e.code === "TRIP_NOT_FOUND") clearSearch(this.c);
    }
    this.c.misses = this.missed ? this.c.misses + 1 : 0;
    return this.finish();
  }

  // ───────────────────────── on-screen controls ─────────────────────────

  private async onAction(a: Exclude<Action, { type: "text" }>) {
    const c = this.c;
    if (c.completed && ["search", "pick", "edit", "filter", "selectTrip"].includes(a.type)) await this.restart();
    switch (a.type) {
      case "setLanguage": return this.setLanguage(a.code);
      case "answer": return this.onYesNo(a.yes);
      case "command": return this.command(a.name);
      case "search": {
        if (!city(a.source) || !city(a.destination)) throw new AppError("INVALID_CITY", "Choose both cities from the list.", 422);
        if (a.source === a.destination) throw new AppError("SAME_CITY", this.t("sameCity"), 422);
        if (!this.dateOk(a.date)) throw new AppError("BAD_DATE", this.t("badDate", { n: this.d.windowDays }), 422);
        await this.dropBooking();
        clearSearch(c);
        Object.assign(c, {
          languageSet: true, started: true, source: a.source, destination: a.destination, routeConfirmed: true, travelDate: a.date, dateConfirmed: true,
          departureTimeRange: TIME_RANGES[a.time], passengerCount: a.passengers, busType: a.busType, preferences: a.preferences, prefsAsked: true,
        });
        c.passengers = c.passengers.slice(0, a.passengers);
        return;
      }
      case "pick": return this.pick(a.what, a.value);
      case "gender": { const p = this.current(); if (p) p.gender = a.value; return; }
      case "sort": c.sort = a.by; c.searched = false; c.shown = 0; return;
      case "filter":
        if (a.time) c.departureTimeRange = TIME_RANGES[a.time];
        if (a.busType) c.busType = a.busType;
        if (a.preferences) c.preferences = a.preferences;
        c.searched = false; c.shown = 0; return;
      case "selectTrip": return this.chooseTrip(a.tripId);
      case "setPoints":
        if (a.boarding) c.boardingPoint = a.boarding;
        if (a.dropping) c.droppingPoint = a.dropping;
        c.pointsConfirmed = false;
        if (a.confirm) await this.confirmPoints();
        return;
      case "toggleSeat": return this.toggleSeat(a.seat);
      case "holdSeats": return this.hold();
      case "setPassengers":
        c.passengers = a.passengers;
        c.passengersConfirmed = a.passengers.length;
        c.assistanceAsked = true;
        c.summaryConfirmed = false;
        return this.save();
      case "editPassenger": { const p = c.passengers[a.index]; if (p) { delete p[a.field]; c.passengersConfirmed = Math.min(c.passengersConfirmed, a.index); c.summaryConfirmed = false; } return; }
      case "assistance": return this.setAssistance(a.items);
      case "edit": return this.edit(a.target);
    }
  }

  private pick(what: string, v: string) {
    const c = this.c;
    c.started = true;
    if ((what === "source" || what === "destination") && city(v)) return this.setCity(what, [v]);
    if (what === "date") return this.setDate(v);
    if (what === "time" && v in TIME_RANGES) return this.change(() => { c.departureTimeRange = TIME_RANGES[v as keyof typeof TIME_RANGES]; });
    if (what === "passengers") return this.setCount(+v);
    if (what === "busType") return this.change(() => { c.busType = v as BookingContext["busType"]; c.pending = null; });
    if (what === "base") return this.setBus({ busBase: v as "SLEEPER" });
    if (what === "ac") return this.setBus({ ac: v === "true" });
  }

  private async command(name: string) {
    const c = this.c;
    switch (name) {
      case "book": if (c.completed) await this.restart(); c.started = true; return;
      case "help": this.add("help"); this.add("trySaying", { options: ["repeat", "goBack", "slower", "faster", "whereAmI", "stopWord", "startOver"].map((k) => this.t(k)).join(", ") }); return;
      case "back": return this.back();
      case "where": return this.where();
      case "slower": case "faster": this.effect = name; return;
      case "pause": this.effect = "pause"; this.add("asleep"); this.quiet = true; return;
      case "restart": await this.restart(); this.add("restart"); return;
      case "more": this.presentMore(); return;
      case "trips": this.effect = "openTrips"; this.add("showTrips"); return;
      case "pay": if (stepOf(c) === "PAYMENT") this.effect = "openCheckout"; return;
      case "skip": if (stepOf(c) === "PREFERENCES") c.prefsAsked = true; if (stepOf(c) === "ASSISTANCE") await this.setAssistance([]); return;
      // "repeat" and "refresh" change nothing, so the current question is asked again.
    }
  }

  // ───────────────────────── speech and typing ─────────────────────────

  private async onText(text: string, confidence?: number) {
    const c = this.c, step = stepOf(c);
    if (["PASSENGERS", "RESULTS", "BOARDING", "DROPPING"].includes(step) || (c.pending?.kind === "city" && c.pending.ids.length > 1)) text = soundsLikeNumber(text);
    const n = await this.d.understand(text, step, c);
    /** Barely heard. It may start a question, but never settles one that matters. */
    const unsure = confidence !== undefined && confidence > 0 && confidence < 0.4;

    if (n.intent === "restart") return this.command("restart");
    if (n.intent === "repeat") return;
    if (n.intent === "back" || n.intent === "where" || n.intent === "slower" || n.intent === "faster" || n.intent === "pause") return this.command(n.intent);
    if (n.language && (step === "LANGUAGE" || n.language !== c.language)) {
      this.setLanguage(n.language);
      if (step !== "LANGUAGE") return;
      if (!n.source && !n.city && !n.destination) return;
    }
    if (n.intent === "help" && step !== "ASSISTANCE") return this.command("help");
    if (await this.travelQuestion(n, step)) return;

    if (unsure) {
      if (c.pending?.kind === "cancel" || step === "PAYMENT" || step === "SUMMARY") return this.sorry();
      // A city that was barely heard is asked about, not written down.
      if (n.city?.length === 1 && !c.pending && !n.source && !n.destination && ["LANGUAGE", "START", "SOURCE", "DESTINATION"].includes(step)) { c.languageSet = c.started = true; c.pending = { kind: "city", role: c.source ? "destination" : "source", ids: n.city }; return; }
    }

    if (c.completed && (n.source || n.destination || n.city || n.date)) await this.restart();
    if (c.pending && (await this.onPending(n, text))) return;
    if (n.intent === "cancel" && c.bookingId && !c.completed) { await this.restart(); this.add("restart"); return; }
    if (step === "PASSENGER" && n.intent !== "change") return this.onPassenger(text, n);
    if (step === "PASSENGER" && n.field) { const i = c.passengersConfirmed; if (c.passengers[i]) delete c.passengers[i][n.field]; return; }

    // Corrections to earlier answers are welcome at any point.
    const changed = await this.applyJourney(n, step);
    if (n.intent === "change" && !changed) return this.changeByName(text, step);
    if (n.guess && !c.pending) { c.pending = { kind: "city", role: step === "SOURCE" ? "source" : "destination", ids: [n.guess] }; return; }
    if (changed) { if (["SOURCE", "DESTINATION", "DATE", "TIME", "PASSENGERS", "BUS_TYPE", "PREFERENCES", "START", "LANGUAGE"].indexOf(step) < 0 && !this.out.length) this.add("updated"); return; }

    switch (step) {
      case "LANGUAGE": if (n.intent === "book" || n.yes) { c.languageSet = c.started = true; return; } return this.sorry();
      case "START": if (n.intent === "book" || n.yes) { c.started = true; return; } return this.sorry();
      case "SOURCE": case "DESTINATION":
        return this.sorry();
      case "CONFIRM_ROUTE": case "CONFIRM_DATE": case "CONFIRM_POINTS": case "SUMMARY":
        if (n.no) return this.onYesNo(false);
        if (n.yes || (step === "SUMMARY" && n.intent === "pay")) return this.onYesNo(true);
        return this.sorry();
      case "PASSENGERS": if (n.number !== undefined && n.number > 0) return this.setCount(n.number); return this.sorry();
      case "PREFERENCES": if (n.no) { c.prefsAsked = true; return; } return this.sorry();
      case "RESULTS": return this.onResults(n, text);
      case "BOARDING": case "DROPPING": return this.onPoint(n, text, step);
      case "SEATS": return this.onSeat(n);
      case "ASSISTANCE": if (n.assistance) return this.setAssistance(n.assistance); if (n.no) return this.setAssistance([]); if (n.yes) return this.setAssistance(["other"]); return this.sorry();
      // Only the words "pay now" approve a payment. Anything else, even "yes", hears the amount and the choice again.
      case "PAYMENT": if (approves(text, n, this.lang)) this.effect = "openCheckout"; else if (!n.yes && !n.no && n.intent !== "pay") this.sorry(); return;
      case "DONE": if (n.intent === "book") { await this.restart(); c.started = true; return; } return this.sorry();
      default: return this.sorry();
    }
  }

  private sorry() { this.missed = true; this.out = [this.t("sorry")]; if (this.heard) this.add("heardAs", { text: this.heard.slice(0, 80) }); }

  /** Recognisers often have the right words as their second or third guess. The one that answers the question wins. */
  private async bestGuess(all: string[]): Promise<string> {
    const list = [...new Set(all.map((t) => t.trim()).filter(Boolean))];
    if (list.length < 2 || (this.lang !== "en" && !lexicon(this.lang))) return all[0];
    const c = this.c, step = stepOf(c), p = c.pending, f = step === "PASSENGER" ? await this.field() : null;
    const free = step === "SEATS" ? new Set((await this.getSeats()).filter((s) => s.state === "available").map((s) => s.number)) : null;
    const counts = ["PASSENGERS", "RESULTS", "BOARDING", "DROPPING"].includes(step);
    const score = (text: string): number => {
      const n = parseRules({ text: counts ? soundsLikeNumber(text) : text, step, lang: this.lang, today: this.d.today });
      const max = step === "PASSENGERS" ? 6 : step === "RESULTS" ? c.order.length : 9, number = n.number !== undefined && n.number !== 0 && n.number <= max;
      const command = n.intent && ["restart", "repeat", "help", "back", "where", "slower", "faster", "pause", "cancel", "change", "trips"].includes(n.intent) ? 2 : 0;
      const ends = (n.source ? 2 : 0) + (n.destination ? 2 : 0) + (n.city ? 2 : 0) + (n.date ? 1 : 0) + (n.time ? 1 : 0);
      const said = n.yes || n.no ? 3 : 0;
      if (f === "phone") return normalisePhone(spokenDigits(text, this.lang)) ? 5 : command;
      if (f === "age") return n.number && n.number <= 120 ? 4 : command;
      if (f === "gender") return n.gender ? 4 : command;
      if (f) return command;
      if (p) return Math.max(said, ends, p.kind === "ac" || p.kind === "base" ? (n.busType || n.busBase || n.ac !== undefined ? 3 : 0) : 0, p.kind === "city" && number ? 3 : 0, p.kind === "seat" && n.seat && free?.has(n.seat) ? 4 : 0, command);
      switch (step) {
        case "LANGUAGE": return Math.max(n.language ? 4 : 0, ends, n.intent === "book" ? 1 : 0, command);
        case "TIME": return Math.max(n.time ? 4 : 0, command);
        case "PASSENGERS": return Math.max(n.count || number ? 4 : 0, command);
        case "BUS_TYPE": return Math.max(n.busType || n.busBase || n.ac !== undefined ? 4 : 0, command);
        case "PREFERENCES": return Math.max(n.prefs ? 4 : 0, said, command);
        case "RESULTS": return Math.max(number ? 4 : 0, n.intent && ["more", "cheaper", "details", "compare", "earliest", "fastest"].includes(n.intent) ? 3 : 0, command);
        case "BOARDING": case "DROPPING": return Math.max(number ? 3 : 0, command);
        case "SEATS": return Math.max(n.seat && free?.has(n.seat) ? 5 : 0, n.seatKind ? 3 : 0, said, command);
        case "ASSISTANCE": return Math.max(n.assistance ? 4 : 0, said, command);
        case "PAYMENT": return Math.max(approves(text, n, this.lang) ? 1 : 0, command);
        default: return Math.max(ends || (n.guess ? 1 : 0), step.startsWith("CONFIRM") || step === "SUMMARY" || step === "PASSENGER" ? said || (n.field ? 2 : 0) : 0, command);
      }
    };
    // Equal scores keep the recogniser's own order. A payment is approved only by its first choice.
    return step === "PAYMENT" ? all[0] : list.map((t, i) => ({ t, i, s: score(t) })).sort((a, b) => b.s - a.s || a.i - b.i)[0].t;
  }

  /** Undoes the last answer, one question at a time. */
  private async back() {
    const c = this.c, step = stepOf(c);
    if (c.pending) { const seat = c.pending.kind === "hold"; c.pending = null; if (seat) c.selectedSeats = c.selectedSeats.slice(0, -1); return; }
    switch (step) {
      case "DESTINATION": c.source = null; return;
      case "CONFIRM_ROUTE": c.destination = null; return;
      case "DATE": c.routeConfirmed = false; return;
      case "CONFIRM_DATE": case "TIME": return this.edit("date");
      case "PASSENGERS": return this.edit("time");
      case "BUS_TYPE": return this.edit("passengers");
      case "PREFERENCES": return this.edit("busType");
      case "RESULTS": clearSearch(c); c.prefsAsked = false; c.preferences = {}; return;
      case "BOARDING": return this.edit("bus");
      case "DROPPING": c.boardingPoint = null; return;
      case "CONFIRM_POINTS": c.droppingPoint = null; return;
      case "SEATS": return this.edit("points");
      case "PASSENGER": {
        const p = c.passengers[c.passengersConfirmed], last = p && (["phone", "gender", "age", "name"] as const).find((k) => p[k] !== undefined);
        if (last) delete p[last]; else if (c.passengersConfirmed > 0) c.passengersConfirmed--; else await this.edit("seats");
        return;
      }
      case "ASSISTANCE": c.passengersConfirmed = Math.max(0, c.passengersConfirmed - 1); return;
      case "SUMMARY": c.assistanceAsked = false; return;
      case "PAYMENT": c.summaryConfirmed = false; return;
    }
  }
  /** Everything chosen so far in one sentence. On screen this is the "Your journey so far" card. */
  private where() {
    const c = this.c, L = this.lang, t = c.departureTimeRange;
    const facts = [
      c.source && cityName(c.source, L), c.destination && cityName(c.destination, L), c.travelDate && formatDate(c.travelDate, L), t && t.label !== "exact" && this.t(t.label === "any" ? "any" : t.label),
      c.passengerCount && this.t("people", { n: c.passengerCount }), c.busType && c.busType !== "ANY" && BUS_TYPE_LABEL[c.busType], ...c.selectedSeats,
    ].filter(Boolean);
    if (facts.length) this.add("soFar", { facts: facts.join(", ") });
  }

  private async onPending(n: Nlu, text: string): Promise<boolean> {
    const c = this.c, p = c.pending!;
    if (p.kind === "city") {
      const named = findCities(normalise(text)).flatMap((m) => m.ids);
      const byState = p.ids.filter((id) => normalise(text).includes(city(id)!.state.toLowerCase()));
      const chosen = byState.length === 1 ? byState[0] : p.ids.length > 1 && n.number && p.ids[n.number - 1] ? p.ids[n.number - 1] : p.ids.length === 1 && n.yes ? p.ids[0] : null;
      if (chosen) { c.pending = null; this.setCity(p.role, [chosen]); return true; }
      if (n.no) { c.pending = null; return true; }
      if (named.length && !named.every((id) => p.ids.includes(id))) { c.pending = null; return false; }
      this.sorry();
      return true;
    }
    if (p.kind === "ac" && (n.ac !== undefined || n.busType)) { c.pending = null; this.setBus(n.busType ? n : { busBase: p.base, ac: n.ac }); return true; }
    if (p.kind === "base" && (n.busBase || n.busType)) { c.pending = null; this.setBus(n.busType ? n : { busBase: n.busBase, ac: p.ac }); return true; }
    if (p.kind === "seat" || p.kind === "hold" || p.kind === "cancel") {
      if (n.no && !n.seat && !n.seatKind) { await this.onYesNo(false); return true; }
      if (n.yes && !n.seat) { await this.onYesNo(true); return true; }
      if (p.kind === "cancel") { this.sorry(); return true; }
    }
    c.pending = null;
    return false;
  }

  private async onYesNo(yes: boolean) {
    const c = this.c, p = c.pending, step = stepOf(c);
    if (p) {
      c.pending = null;
      if (p.kind === "city") { if (yes && p.ids.length === 1) this.setCity(p.role, p.ids); return; }
      if (p.kind === "seat") { if (yes) await this.toggleSeat(p.seat); return; }
      if (p.kind === "hold") { if (yes) return this.hold(); c.selectedSeats = []; return; }
      if (p.kind === "cancel") {
        if (!yes) { this.add("kept"); return; }
        await this.d.cancel(p.bookingId, p.refundPaise);
        this.add("cancelled", { refund: rupee(p.refundPaise) });
        return;
      }
      if (p.kind === "ac" || p.kind === "base") { this.sorry(); return; }
    }
    if (step === "CONFIRM_ROUTE") { if (yes) c.routeConfirmed = true; else { c.source = null; c.destination = null; } return; }
    if (step === "CONFIRM_DATE") { if (yes) c.dateConfirmed = true; else c.travelDate = null; return; }
    if (step === "CONFIRM_POINTS") { if (yes) return this.confirmPoints(); c.boardingPoint = null; c.droppingPoint = null; return; }
    if (step === "PASSENGER") {
      if (await this.field()) return this.sorry();
      if (yes) c.passengersConfirmed++; else { this.add("askWrong"); this.quiet = true; }
      return;
    }
    if (step === "PREFERENCES" && !yes) { c.prefsAsked = true; return; }
    if (step === "ASSISTANCE") return this.setAssistance(yes ? ["other"] : []);
    if (step === "SUMMARY") { if (yes) c.summaryConfirmed = true; else this.askChange(); return; }
    if (step === "PAYMENT" && yes) { this.effect = "openCheckout"; return; }
    this.sorry();
  }

  // ───────────────────────── journey details ─────────────────────────

  private setLanguage(code: BookingContext["language"]) {
    this.c.language = code;
    this.c.languageSet = true;
    this.add("langSet", { language: language(code).native });
  }

  /** Applies any journey facts in the message. Returns whether something was used. */
  private async applyJourney(n: Nlu, step: Step): Promise<boolean> {
    const c = this.c;
    let used = false;
    if (n.source || n.destination) {
      c.started = true;
      if (n.source) this.setCity("source", n.source);
      if (n.destination) this.setCity("destination", n.destination);
      used = true;
    } else if (n.city) {
      const role = step === "DESTINATION" || (step === "CONFIRM_ROUTE" && !n.no) || (c.source && !c.destination) ? "destination" : step === "SOURCE" || !c.source ? "source" : "destination";
      c.started = true;
      this.setCity(role, n.city);
      used = true;
    }
    // Later questions have numbers and words of their own that are not about dates or times.
    const early = ["LANGUAGE", "START", "SOURCE", "DESTINATION", "CONFIRM_ROUTE", "DATE", "CONFIRM_DATE", "TIME", "PASSENGERS", "BUS_TYPE", "PREFERENCES", "RESULTS"].includes(step);
    if (n.date) { this.setDate(n.date); used = true; }
    if (n.time && (early || n.intent === "change")) { this.change(() => { c.departureTimeRange = n.time!; }); used = true; }
    if (n.count && n.count > 0 && (early || n.intent === "change")) { this.setCount(n.count); used = true; }
    if ((n.busType || n.busBase || n.ac !== undefined) && (early || n.intent === "change")) { this.setBus(n); used = true; }
    if (n.prefs && step !== "SEATS" && step !== "ASSISTANCE" && early) {
      c.preferences = { ...c.preferences, ...n.prefs };
      if (step === "PREFERENCES") c.prefsAsked = true;
      if (c.searched) { c.searched = false; c.shown = 0; }
      used = true;
    }
    // "Yes, in the morning" confirms and adds something.
    if (used && n.yes && step === "CONFIRM_ROUTE" && c.source && c.destination && (!n.source || n.source[0] === c.source) && (!n.destination || n.destination[0] === c.destination) && !n.city) c.routeConfirmed = true;
    if (used && n.yes && step === "CONFIRM_DATE" && !n.date) c.dateConfirmed = true;
    if (used && ["START", "LANGUAGE"].includes(step)) c.started = true;
    if (used && c.bookingId && !c.selectedBusId) await this.dropBooking();
    return used;
  }

  /** Runs a change that makes earlier search results out of date. */
  private change(f: () => void) {
    f();
    const { bookingId } = this.c;
    if (this.c.searched || this.c.selectedBusId) clearSearch(this.c);
    this.c.bookingId = bookingId;
  }

  private setCity(role: "source" | "destination", ids: string[]) {
    const c = this.c;
    if (ids.length > 1) { c.pending = { kind: "city", role, ids }; return; }
    if (c.pending?.kind === "city") c.pending = null;
    const other = role === "source" ? c.destination : c.source;
    if (other === ids[0]) { this.out.push(this.t("sameCity")); return; }
    if (c[role] === ids[0]) return;
    this.change(() => { c[role] = ids[0]; c.routeConfirmed = false; });
  }
  private dateOk(d: string) { const n = daysBetween(this.d.today, d); return n >= 0 && n <= this.d.windowDays; }
  private setDate(d: string) {
    if (!this.dateOk(d)) { this.add("badDate", { n: this.d.windowDays }); return; }
    // Saying the same date again counts as confirming it.
    if (d === this.c.travelDate) { this.c.dateConfirmed = true; return; }
    this.change(() => { this.c.travelDate = d; this.c.dateConfirmed = false; });
  }
  private setCount(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 6) { this.add("badCount"); return; }
    this.change(() => { this.c.passengerCount = n; this.c.passengers = this.c.passengers.slice(0, n); });
  }
  private setBus(n: Pick<Nlu, "busType" | "busBase" | "ac">): void {
    const c = this.c;
    if (n.busType) return this.change(() => { c.busType = n.busType!; c.pending = null; });
    if (n.busBase && n.ac !== undefined) return this.change(() => { c.busType = `${n.ac ? "" : "NON_"}AC_${n.busBase}` as BookingContext["busType"]; c.pending = null; });
    if (n.busBase) { if (c.pending?.kind === "base") { const { ac } = c.pending; c.pending = null; return this.setBus({ busBase: n.busBase, ac }); } c.pending = { kind: "ac", base: n.busBase }; return; }
    if (n.ac !== undefined) { if (c.pending?.kind === "ac") { const { base } = c.pending; c.pending = null; return this.setBus({ busBase: base, ac: n.ac }); } c.pending = { kind: "base", ac: n.ac }; }
  }

  private changeByName(text: string, step: Step) {
    const t = normalise(text);
    const target = (/\bseat|berth/.test(t) ? "seats" : /\bbus\b/.test(t) ? "bus" : /\bdate|day\b/.test(t) ? "date" : /\btime\b/.test(t) ? "time" : /board|drop|point/.test(t) ? "points" : /name|age|phone|mobile|passenger|detail/.test(t) ? "details" : /from|to|city|route|destination/.test(t) ? "route" : null);
    if (target) return this.edit(target);
    if (step === "SEATS") { this.c.selectedSeats = []; return; }
    this.askChange();
  }
  private askChange() { this.add("askChange"); this.chips = this.editChips(); this.quiet = true; }

  private async edit(target: Extract<Action, { type: "edit" }>["target"]) {
    const c = this.c;
    c.pending = null;
    c.summaryConfirmed = false;
    switch (target) {
      case "route": await this.dropBooking(); clearSearch(c); c.source = null; c.destination = null; c.routeConfirmed = false; return;
      case "date": await this.dropBooking(); clearSearch(c); c.travelDate = null; c.dateConfirmed = false; return;
      case "time": await this.dropBooking(); clearSearch(c); c.departureTimeRange = null; return;
      case "passengers": await this.dropBooking(); clearSearch(c); c.passengerCount = null; return;
      case "busType": await this.dropBooking(); clearSearch(c); c.busType = null; return;
      case "bus": await this.dropBooking(); clearSelection(c); c.shown = 0; return;
      case "points": c.boardingPoint = null; c.droppingPoint = null; c.pointsConfirmed = false; return;
      case "seats": c.selectedSeats = []; c.seatsHeld = false; return;
      case "details": c.passengersConfirmed = 0; c.assistanceAsked = false; c.passengers = c.passengers.map((p) => ({ ...p })); return;
    }
  }
  private async dropBooking() {
    const id = this.c.bookingId;
    if (id && !this.c.completed) await this.d.release(id);
    this.c.bookingId = null;
  }
  private async restart() {
    await this.dropBooking();
    const { language: l } = this.c;
    Object.assign(this.c, newContext(l, true), { started: true });
  }

  // ───────────────────────── buses ─────────────────────────

  private trips: Trip[] = [];
  /** Loads results and fixes their order. The same order is spoken, numbered on screen, and used for "the second one". */
  private async runSearch() {
    const c = this.c;
    const all = await this.d.search({ sourceId: c.source!, destinationId: c.destination!, date: c.travelDate!, passengers: c.passengerCount! });
    if (c.searched) {
      const by = new Map(all.map((t) => [t.id, t]));
      this.trips = c.order.map((id) => by.get(id)).filter((t): t is Trip => Boolean(t));
      c.order = this.trips.map((t) => t.id);
      return;
    }
    const p = c.preferences;
    const key = { departure: (t: Trip) => Date.parse(t.departsAt), price: (t: Trip) => t.farePaise, duration: (t: Trip) => t.durationMin }[c.sort];
    this.trips = all.filter((t) => matches(t, c.busType, p) && inRange(minutesOfDay(t.departsAt), c.departureTimeRange!)).sort((a, b) => key(a) - key(b) || a.id.localeCompare(b.id));
    c.order = this.trips.map((t) => t.id);
    c.searched = true;
    c.shown = 0;
  }
  private describe(t: Trip, i: number) {
    return this.t("option", { i, operator: t.operator.name, dep: formatTime(t.departsAt, this.lang), arr: formatTime(t.arrivesAt, this.lang), type: BUS_TYPE_LABEL[t.type], fare: rupee(t.farePaise) });
  }
  private details(t: Trip, i: number) {
    const has = [...t.amenities.map((a) => AMENITY_LABEL[a]), ...t.accessibility.map((a) => FACILITY_LABEL[a])];
    return this.t("details", { i, operator: t.operator.name, type: BUS_TYPE_LABEL[t.type], duration: duration(t.durationMin), seats: t.seatsAvailable, amenities: has.join(", ") || "-" });
  }
  private advance = false;
  private presentMore() {
    this.advance = true;
    if (stepOf(this.c) === "RESULTS" && this.c.shown >= this.c.order.length) this.add("noMore");
  }
  private async onResults(n: Nlu, text: string) {
    const c = this.c;
    // Numbers refer to the list as it was read out, even if a bus has since sold out.
    const heard = [...c.order];
    await this.runSearch();
    if (n.intent === "cheaper" || n.intent === "earliest" || n.intent === "fastest") { c.sort = n.intent === "cheaper" ? "price" : n.intent === "earliest" ? "departure" : "duration"; c.searched = false; return; }
    if (n.intent === "more") return this.presentMore();
    const t = normalise(text);
    const byName = this.trips.filter((x) => t.includes(x.operator.name.toLowerCase().split(" ")[0]));
    const idx = n.number === -1 ? this.trips.length - 1 : n.number ? n.number - 1 : byName.length === 1 ? this.trips.indexOf(byName[0]) : -1;
    if (n.intent === "compare") { this.trips.slice(0, 2).forEach((x, i) => this.out.push(this.details(x, i + 1), this.t("option", { i: i + 1, operator: x.operator.name, dep: formatTime(x.departsAt, this.lang), arr: formatTime(x.arrivesAt, this.lang), type: BUS_TYPE_LABEL[x.type], fare: rupee(x.farePaise) }))); this.quiet = true; this.add("askPick"); return; }
    if (n.intent === "details") { const i = idx >= 0 ? idx : Math.max(0, c.shown - 2); const x = this.trips[i]; if (x) { this.out.push(this.details(x, i + 1)); this.quiet = true; this.add("askPick"); return; } }
    if (n.number && n.number > 0 && heard[n.number - 1]) return this.chooseTrip(heard[n.number - 1]);
    if (idx >= 0 && this.trips[idx]) return this.chooseTrip(this.trips[idx].id);
    if ((n.yes && this.trips.length === 1) || (n.anything && this.trips.length)) return this.chooseTrip(this.trips[Math.max(0, c.shown - 2)].id);
    this.sorry();
  }
  private async chooseTrip(id: string) {
    const c = this.c;
    // Only a bus from the list the passenger was shown can be chosen.
    if (!c.order.includes(id)) throw new AppError("TRIP_NOT_FOUND", "That bus is not in your current results. Choose one from the list.", 404);
    clearSelection(c);
    const r = await this.d.selectTrip(id);
    c.selectedBusId = id;
    c.bookingId = r.bookingId;
  }

  // ───────────────────────── stops and seats ─────────────────────────

  private trip: Trip | null = null;
  private async getTrip() { return (this.trip ??= await this.d.getTrip(this.c.selectedBusId!))!; }

  private async onPoint(n: Nlu, text: string, step: "BOARDING" | "DROPPING") {
    const trip = await this.getTrip();
    const list = step === "BOARDING" ? trip.boardingPoints : trip.droppingPoints;
    const t = normalise(text);
    // The city name is in every stop, so only the distinguishing words count.
    const cityWords = `${cityName(trip.sourceId)} ${cityName(trip.destinationId)}`.toLowerCase().split(" ");
    const scored = list.map((p) => ({ p, s: p.name.toLowerCase().split(" ").filter((w) => !cityWords.includes(w) && t.split(" ").includes(w)).length })).sort((a, b) => b.s - a.s);
    const byName = scored[0].s > 0 && scored[0].s > (scored[1]?.s ?? 0) ? scored[0].p : null;
    const p = byName ?? (n.number === -1 ? list.at(-1) : n.number ? list[n.number - 1] : n.anything ? list[0] : null);
    if (!p) return this.sorry();
    if (step === "BOARDING") this.c.boardingPoint = p.id; else this.c.droppingPoint = p.id;
  }
  private async confirmPoints() {
    const c = this.c;
    if (!c.boardingPoint || !c.droppingPoint || !c.bookingId) throw new AppError("INVALID_POINT", "Choose both stops first.", 422);
    await this.d.setPoints(c.bookingId, c.boardingPoint, c.droppingPoint);
    c.pointsConfirmed = true;
  }

  private seats: SeatInfo[] | null = null;
  private async getSeats() { return (this.seats ??= await this.d.getSeats(this.c.selectedBusId!)); }
  private neighbour(s: SeatInfo, all: SeatInfo[]) { return all.find((x) => x.deck === s.deck && x.row === s.row && Math.abs(x.col - s.col) === 1); }
  private seatText(s: SeatInfo, all: SeatInfo[]) {
    const near = this.neighbour(s, all);
    return [s.deck === "LOWER" ? this.t("lowerBerth") : s.deck === "UPPER" ? this.t("upperBerth") : null, s.position === "WINDOW" ? this.t("window") : this.t("aisle"), near && this.t("nextTo", { seat: near.number })].filter(Boolean).join(", ");
  }
  private async onSeat(n: Nlu) {
    const c = this.c, all = await this.getSeats();
    if (n.seat) {
      const s = all.find((x) => x.number === n.seat);
      if (n.intent === "remove") { c.selectedSeats = c.selectedSeats.filter((x) => x !== n.seat); return; }
      if (!s || s.state !== "available") { this.add("seatTaken", { seat: n.seat }); return; }
      if (c.selectedSeats.includes(n.seat)) return;
      return this.toggleSeat(n.seat);
    }
    if (n.intent === "remove") { c.selectedSeats = c.selectedSeats.slice(0, -1); return; }
    if (n.seatKind || n.anything || n.intent === "listSeats" || n.intent === "more" || n.yes) {
      const k = n.seatKind ?? (c.preferences.lower ? "lower" : c.preferences.window ? "window" : undefined);
      const s = all.find((x) => x.state === "available" && !x.ladiesOnly && !c.selectedSeats.includes(x.number) && (!n.prefs?.window || x.position === "WINDOW") && (!k || (k === "window" ? x.position === "WINDOW" : x.deck === k.toUpperCase())));
      if (!s) { this.add("seatNone"); return; }
      c.pending = { kind: "seat", seat: s.number };
      return;
    }
    this.sorry();
  }
  private async toggleSeat(number: string) {
    const c = this.c;
    c.pending = null;
    if (c.selectedSeats.includes(number)) { c.selectedSeats = c.selectedSeats.filter((s) => s !== number); return; }
    const s = (await this.getSeats()).find((x) => x.number === number);
    if (!s || s.state !== "available") { this.add("seatTaken", { seat: number }); return; }
    // With every place filled, a new choice replaces the oldest one.
    c.selectedSeats = [...c.selectedSeats, number].slice(-c.passengerCount!);
    this.add("seatPicked", { seat: number });
    if (s.ladiesOnly) this.add("ladiesSeat");
  }
  private async hold() {
    const c = this.c;
    if (c.selectedSeats.length !== c.passengerCount) return;
    c.pending = null;
    const trip = await this.getTrip();
    let status = (await this.d.booking(c.bookingId!)).status;
    if (status === "EXPIRED" || status === "FAILED") {
      // The old booking is closed, so a fresh one is opened for the same bus and stops.
      c.bookingId = (await this.d.selectTrip(trip.id)).bookingId;
      await this.d.setPoints(c.bookingId, c.boardingPoint!, c.droppingPoint!);
      status = "BUS_SELECTED";
    }
    const { expiresAt } = await this.d.hold(c.bookingId!, c.selectedSeats);
    c.seatsHeld = true;
    c.summaryConfirmed = false;
    this.add("held", { time: formatTime(expiresAt, this.lang) });
    // Details given earlier are kept, so changing seats does not mean starting again.
    if (c.assistanceAsked && c.passengersConfirmed === c.passengerCount) await this.save();
  }
  /** Before each turn, notices if the seat hold ran out or payment finished elsewhere. */
  private async checkHold() {
    const c = this.c;
    if (!c.seatsHeld || !c.bookingId || c.completed) return;
    const b = await this.d.booking(c.bookingId);
    if (b.status === "CONFIRMED") { c.completed = true; c.summaryConfirmed = true; return; }
    const lapsed = b.status === "EXPIRED" || (["SEAT_LOCKED", "PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING"].includes(b.status) && b.lockExpiresAt && Date.parse(b.lockExpiresAt) < Date.now());
    if (lapsed) { c.seatsHeld = false; c.selectedSeats = []; c.summaryConfirmed = false; c.pending = null; this.add("holdEnded"); }
  }

  // ───────────────────────── passengers ─────────────────────────

  private current(): PassengerInput | null {
    const c = this.c;
    if (stepOf(c) !== "PASSENGER") return null;
    return (c.passengers[c.passengersConfirmed] ??= {});
  }
  private async field() {
    const c = this.c, i = c.passengersConfirmed;
    const trip = await this.getTrip();
    const ladies = (await this.getSeats()).find((s) => s.number === c.selectedSeats[i])?.ladiesOnly ?? false;
    return missingField(c.passengers[i], i, trip.requires, ladies);
  }
  private async onPassenger(text: string, n: Nlu) {
    const p = this.current()!, f = await this.field(), t = normalise(text);
    if (!f) {
      // "The age is wrong", or just "age", asks for that one thing again.
      if (n.field) { if (n.field in p) delete p[n.field]; return; }
      if (n.no) return this.onYesNo(false); if (n.yes) return this.onYesNo(true); return this.sorry();
    }
    if (f === "name") {
      if ((n.yes || n.no) && t.split(" ").length === 1) return this.sorry();
      const spelt = t.split(/\s+(?:space|gap)\s+/).map((w) => w.split(/[\s-]+/)), byLetter = spelt.every((w) => w.every((x) => /^[a-z]$/.test(x))) && spelt.flat().length > 2;
      const name = (byLetter ? spelt.map((w) => w.join("")).join(" ") : text).normalize("NFC").trim().replace(/[.,!?।]+$/g, "")
        .replace(/^(?:(?:hi|hello|yes),?\s+)?(?:my|the|his|her|their|passenger'?s?)?\s*(?:full\s+)?(?:name\s+is|name's|this is|i am|i'm|it is|it's)\s+/i, "")
        .replace(/^(?:मेरा नाम|माझे नाव|என் பெயர்|என்னுடைய பெயர்|నా పేరు|ನನ್ನ ಹೆಸರು|എന്റെ പേര്|আমার নাম|મારું નામ|ਮੇਰਾ ਨਾਮ)\s+/, "").replace(/\s+(?:है|आहे|છે|ਹੈ)$/, "").trim();
      if (!/^[\p{L}\p{M}\s.'’-]{2,80}$/u.test(name) || name.split(/\s+/).length > 6) return this.sorry();
      p.name = /^[a-z\s.'’-]+$/i.test(name) ? name.replace(/\b[a-z]/g, (x) => x.toUpperCase()) : name;
    } else if (f === "age") {
      const a = parseNumber(backToEnglish(t, this.lang), lexicon(this.lang));
      if (a === undefined || a < 1 || a > 120) { this.out = [this.t("badAge")]; this.quiet = true; return; }
      p.age = a;
    } else if (f === "gender") {
      if (!n.gender) return this.sorry();
      p.gender = n.gender;
    } else if (f === "phone") {
      const phone = normalisePhone(spokenDigits(text, this.lang));
      if (!phone) { const d = spokenDigits(text, this.lang); this.out = [d && this.t("heardAs", { text: d.split("").join(" ") }), this.t("badPhone")].filter(Boolean); this.quiet = true; return; }
      p.phone = phone;
    } else this.sorry();
  }
  private async setAssistance(items: NonNullable<PassengerInput["assistance"]>) {
    const lead = (this.c.passengers[0] ??= {});
    lead.assistance = items;
    this.c.assistanceAsked = true;
    if (this.c.passengersConfirmed === this.c.passengerCount) await this.save();
  }
  private async save() {
    const c = this.c;
    try { await this.d.savePassengers(c.bookingId!, c.passengers); }
    catch (e) {
      if (e instanceof AppError && e.code === "INVALID_PASSENGERS") {
        const { index = 0, field } = (e.details ?? {}) as { index?: number; field?: keyof PassengerInput };
        if (field && c.passengers[index]) delete c.passengers[index][field];
        c.passengersConfirmed = index;
      }
      throw e;
    }
  }

  // ───────────────────────── after booking ─────────────────────────

  /** Answers come only from the stored booking, never from the language model. */
  private async travelQuestion(n: Nlu, step: Step): Promise<boolean> {
    const asks = ["boardInfo", "arrival", "seatInfo", "policy", "ticket", "trips"].includes(n.intent ?? "") || (n.intent === "cancel" && (!this.c.bookingId || step === "DONE"));
    if (!asks) return false;
    if (n.intent === "trips") {
      const next = await this.d.upcoming();
      if (next) { this.effect = "openTrips"; this.add("showTrips"); this.out.push(this.ticketLine(next)); } else this.add("noBooking");
      this.quiet = Boolean(next);
      return true;
    }
    // "I want a bus ticket" is a booking request, not a question about an existing one.
    const b = this.c.completed && this.c.bookingId ? await this.d.booking(this.c.bookingId) : await this.d.upcoming();
    if (!b || b.status !== "CONFIRMED") { this.add("noBooking"); return true; }
    const L = this.lang, board = b.boardingPoint!, drop = b.droppingPoint!;
    this.quiet = true;
    switch (n.intent) {
      case "boardInfo": this.add("boardAns", { board: board.name, landmark: board.landmark, bt: formatTime(board.time, L), time: formatTime(new Date(Date.parse(board.time) - 15 * 60_000), L) }); break;
      case "arrival": this.add("arriveAns", { drop: drop.name, dt: formatTime(drop.time, L) }); break;
      case "seatInfo": this.add("seatAns", { seats: b.seats.join(", ") }); break;
      case "ticket": this.effect = "openTicket"; this.out.push(this.ticketLine(b)); break;
      case "policy": case "cancel": {
        const q = await this.d.cancelQuote(b.id);
        this.add("policyAns", { refund: rupee(q.refundPaise), charge: rupee(q.chargePaise) });
        if (n.intent === "cancel") this.c.pending = { kind: "cancel", bookingId: b.id, refundPaise: q.refundPaise };
      }
    }
    return true;
  }

  // ───────────────────────── the next question ─────────────────────────

  private ticketLine(b: BookingView) {
    return this.t("tripLine", { from: cityName(b.sourceId, this.lang), to: cityName(b.destinationId, this.lang), date: formatDate(b.travelDate, this.lang), time: formatTime(b.boardingPoint!.time, this.lang), seats: b.seats.join(", "), pnr: letters(b.pnr ?? b.reference) });
  }

  /** Set when the reply already says everything needed. */
  private quiet = false;

  private async finish(): Promise<Reply> {
    const c = this.c;
    this.trip = null;
    if (!(this.quiet && !c.pending)) await this.ask();
    const step = stepOf(c), chips = this.chips ?? (await this.defaultChips(step));
    // Someone who cannot see the buttons needs to hear them. A city we do not serve would otherwise be asked for again and again.
    if (this.missed && chips.length && (c.misses > 1 || ["SOURCE", "DESTINATION"].includes(step)) && step !== "LANGUAGE") this.add("trySaying", { options: chips.slice(0, 6).map((x) => x.label).join(", ") });
    const f = step === "PASSENGER" ? await this.field() : null;
    return { text: this.out.join(" "), textLang: this.lang, chips, step, effect: this.effect, expect: f === "phone" ? "digits" : f === "name" ? "name" : undefined, heard: this.used };
  }

  private async ask() {
    const c = this.c, L = this.lang, p = c.pending;
    if (p?.kind === "city") return p.ids.length > 1 ? this.add("whichCity", { a: this.place(p.ids[0]), b: this.place(p.ids[1]) }) : this.add("didYouMean", { city: cityName(p.ids[0], L) });
    if (p?.kind === "ac") return this.add("askAc");
    if (p?.kind === "base") return this.add("askBus");
    if (p?.kind === "cancel") { const b = await this.d.booking(p.bookingId); return this.add("cancelAsk", { from: cityName(b.sourceId, L), to: cityName(b.destinationId, L), date: formatDate(b.travelDate, L) }); }

    switch (stepOf(c)) {
      case "LANGUAGE": if (!this.out.some((o) => o === this.t("askLanguage"))) this.add("askLanguage"); return;
      case "START": if (!this.out.length) this.add("greet"); return this.add("example");
      case "SOURCE": return this.add("askFrom");
      case "DESTINATION": return this.add("askTo");
      case "CONFIRM_ROUTE": return this.add("confirmRoute", { from: cityName(c.source!, L), to: cityName(c.destination!, L) });
      case "DATE": if (!this.out.includes(this.t("badDate", { n: this.d.windowDays }))) this.add("askDate"); return;
      case "CONFIRM_DATE": return this.add("confirmDate", { date: formatDate(c.travelDate!, L) });
      case "TIME": return this.add("askTime");
      case "PASSENGERS": return this.add("askCount");
      case "BUS_TYPE": return this.add("askBus");
      case "PREFERENCES": return this.add("askPrefs");
      case "RESULTS": {
        await this.runSearch();
        if (!this.trips.length) return this.add("noBuses");
        const fresh = c.shown === 0;
        if (fresh) { this.add("found", { n: this.trips.length }); if (this.trips.some((t) => t.isDemo)) this.add("demoBuses"); }
        // "More" moves on; anything else, such as "repeat", says the same two again.
        const from = fresh ? 0 : this.advance && c.shown < this.trips.length ? c.shown : Math.max(0, c.shown - 2);
        // Two at a time: a long spoken list is hard to hold in memory.
        this.trips.slice(from, from + 2).forEach((t, i) => this.out.push(this.describe(t, from + i + 1)));
        c.shown = Math.min(this.trips.length, from + 2);
        return this.add("askPick");
      }
      case "BOARDING": { const t = await this.getTrip(); return this.add("askBoard", { operator: t.operator.name, points: this.list(t.boardingPoints) }); }
      case "DROPPING": return this.add("askDrop", { points: this.list((await this.getTrip()).droppingPoints) });
      case "CONFIRM_POINTS": { const { b, d } = await this.stops(); return this.add("confirmPoints", { board: b.name, bt: formatTime(b.time, L), drop: d.name, dt: formatTime(d.time, L) }); }
      case "SEATS": {
        if (c.pending?.kind === "seat") { const all = await this.getSeats(); const s = all.find((x) => x.number === (c.pending as { seat: string }).seat)!; return this.add("seatOffer", { seat: s.number, desc: this.seatText(s, all) }); }
        const left = c.passengerCount! - c.selectedSeats.length;
        if (left === 0) { c.pending = { kind: "hold" }; return this.add("confirmSeats", { seats: c.selectedSeats.join(", ") }); }
        return c.selectedSeats.length ? this.add("askSeatMore", { n: left }) : (this.add("askSeat"), this.add("anySeat"));
      }
      case "PASSENGER": {
        const i = c.passengersConfirmed, who = c.passengers[i], f = await this.field();
        if (f === "name") return this.add("askName", { i: i + 1 });
        if (f === "age") return this.add("askAge", { name: who!.name! });
        if (f === "gender") return this.add("askGender");
        if (f === "phone") return this.add("askPhone");
        if (f === "idProof") return this.add("askId");
        // Digits are spaced so they are read one at a time. A name is spelled, because it must match the passenger's ID.
        if (/^[a-z\s.'’-]+$/i.test(who!.name!)) this.add("spelled", { letters: who!.name!.split(/\s+/).map((w) => letters(w.replace(/[^a-z]/gi, "").toUpperCase())).filter(Boolean).join(", ") });
        return this.add("confirmPassenger", { summary: [who!.name, who!.age, who!.gender && this.t(who!.gender), who!.phone?.split("").join(" ")].filter(Boolean).join(", ") });
      }
      case "ASSISTANCE": return this.add("askAssist");
      case "SUMMARY": {
        const b = await this.d.booking(c.bookingId!);
        return this.add("summary", {
          from: cityName(b.sourceId, L), to: cityName(b.destinationId, L), date: formatDate(b.travelDate, L), operator: b.trip.operator.name, type: BUS_TYPE_LABEL[b.trip.type], board: b.boardingPoint!.name,
          bt: formatTime(b.boardingPoint!.time, L), dt: formatTime(b.droppingPoint!.time, L), seats: b.seats.join(", "), names: b.passengers.map((x) => x.name).join(", "), total: rupee(b.totalPaise), fee: rupee(b.feePaise),
        });
      }
      case "PAYMENT": {
        const b = await this.d.booking(c.bookingId!);
        if (["PAYMENT_VERIFIED", "PROVIDER_CONFIRMATION_PENDING", "RECONCILIATION_REQUIRED"].includes(b.status)) return this.add("pendingOperator");
        if (b.failureReason && ["REFUND_PENDING", "REFUNDED"].includes(b.status)) { this.out.push(`${b.failureReason}. Your payment is being returned in full.`); return; }
        if (b.isDemo) this.add("demoPay");
        return this.add("payReady", { total: rupee(b.totalPaise) });
      }
      case "DONE": {
        const b = await this.d.booking(c.bookingId!);
        if (this.out.length) return;
        if (b.status !== "CONFIRMED") return this.add("noBooking");
        this.add("confirmed", { pnr: letters(b.pnr ?? b.reference), board: b.boardingPoint!.name, time: formatTime(new Date(Date.parse(b.boardingPoint!.time) - 15 * 60_000), L) });
        this.add("seatAns", { seats: b.seats.join(", ") });
        // The screen says this too. Someone listening must not travel to a bus stop for a bus that does not exist.
        if (b.isDemo) this.add("demoDone");
        return;
      }
    }
  }
  private place(id: string) { return `${cityName(id, this.lang)}, ${city(id)!.state}`; }
  private list(ps: Trip["boardingPoints"]) { return ps.map((p, i) => `${i + 1}, ${p.name}, ${formatTime(p.time, this.lang)}`).join(". ") + "."; }
  private async stops() {
    const t = await this.getTrip();
    const b = t.boardingPoints.find((x) => x.id === this.c.boardingPoint), d = t.droppingPoints.find((x) => x.id === this.c.droppingPoint);
    if (!b || !d) { this.c.boardingPoint = null; this.c.droppingPoint = null; throw new AppError("INVALID_POINT", "Choose a stop from this bus's list.", 422); }
    return { b, d };
  }

  private editChips(): Chip[] {
    const e = (label: string, target: Extract<Action, { type: "edit" }>["target"]): Chip => ({ label, action: { type: "edit", target } });
    return [e("Change seat", "seats"), e("Edit passenger details", "details"), e("Change bus", "bus"), e("Change date", "date"), { label: this.t("startOver"), action: { type: "command", name: "restart" } }];
  }
  private async defaultChips(step: Step): Promise<Chip[]> {
    const c = this.c, t = (k: string) => this.t(k);
    const yn: Chip[] = [{ label: t("yes"), action: { type: "answer", yes: true } }, { label: t("no"), action: { type: "answer", yes: false } }];
    const pick = (what: Extract<Action, { type: "pick" }>["what"], pairs: [string, string][]): Chip[] => pairs.map(([label, value]) => ({ label, action: { type: "pick", what, value } }));
    const p = c.pending;
    if (p?.kind === "city" && p.ids.length > 1) return p.ids.map((id) => ({ label: this.place(id), action: { type: "pick", what: p.role, value: id } }));
    if (p?.kind === "ac") return pick("ac", [["AC", "true"], ["Non-AC", "false"]]);
    if (p?.kind === "base") return pick("base", [["Sleeper", "SLEEPER"], ["Semi-sleeper", "SEMI_SLEEPER"], ["Seater", "SEATER"]]);
    if (p) return yn;
    switch (step) {
      case "LANGUAGE": return LANGUAGES.filter((l) => l.builtIn).map((l) => ({ label: l.native, action: { type: "setLanguage", code: l.code } }));
      case "START": return [{ label: t("book"), action: { type: "command", name: "book" } }, { label: t("trips"), action: { type: "command", name: "trips" } }, { label: t("helpWord"), action: { type: "command", name: "help" } }];
      case "SOURCE": return pick("source", ["chennai", "bengaluru", "hyderabad", "mumbai", "delhi"].map((id) => [cityName(id, this.lang), id]));
      case "DESTINATION": return pick("destination", ["bengaluru", "chennai", "hyderabad", "mumbai", "coimbatore", "jaipur"].filter((id) => id !== c.source).slice(0, 5).map((id) => [cityName(id, this.lang), id]));
      case "CONFIRM_ROUTE": case "CONFIRM_DATE": case "CONFIRM_POINTS": case "SUMMARY": return yn;
      case "DATE": { const day = (n: number) => new Date(Date.parse(`${this.d.today}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10); return pick("date", [[t("today"), day(0)], [t("tomorrow"), day(1)], [t("dayAfter"), day(2)]]); }
      case "TIME": return pick("time", (["early", "morning", "afternoon", "evening", "night", "any"] as const).map((k) => [t(k), k]));
      case "PASSENGERS": return pick("passengers", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]]);
      case "BUS_TYPE": return [...pick("base", [["Sleeper", "SLEEPER"], ["Semi-sleeper", "SEMI_SLEEPER"], ["Seater", "SEATER"]]), ...pick("busType", [[t("any"), "ANY"]])];
      case "PREFERENCES": return [{ label: t("no"), action: { type: "command", name: "skip" } }, { label: t("window"), action: { type: "text", text: "window seat" } }, { label: t("lowerBerth"), action: { type: "text", text: "lower berth" } }, { label: FACILITY_LABEL.wheelchair_access, action: { type: "text", text: "wheelchair accessible" } }];
      case "RESULTS": return this.trips.length || c.order.length
        ? [...c.order.slice(Math.max(0, c.shown - 2), c.shown).map((tripId): Chip => ({ label: String(c.order.indexOf(tripId) + 1), action: { type: "selectTrip", tripId } })), { label: t("more"), action: { type: "command", name: "more" } }, { label: t("cheaper"), action: { type: "sort", by: "price" } }]
        : [{ label: t("any"), action: { type: "filter", time: "any", busType: "ANY", preferences: {} } }, { label: "Change date", action: { type: "edit", target: "date" } }];
      case "BOARDING": return (await this.getTrip()).boardingPoints.map((x) => ({ label: x.name, action: { type: "setPoints", boarding: x.id } }));
      case "DROPPING": return (await this.getTrip()).droppingPoints.map((x) => ({ label: x.name, action: { type: "setPoints", dropping: x.id } }));
      case "SEATS": return [{ label: t("window"), action: { type: "text", text: "window seat" } }, ...((await this.getSeats()).some((s) => s.deck === "LOWER") ? [{ label: t("lowerBerth"), action: { type: "text" as const, text: "lower berth" } }] : [])];
      case "PASSENGER": {
        const f = await this.field();
        if (f === "gender") return (["female", "male", "other"] as const).map((g) => ({ label: t(g), action: { type: "gender", value: g } }));
        if (f) return [];
        return [...yn, ...(["name", "age", ...(c.passengersConfirmed === 0 ? (["phone"] as const) : [])] as const).map((field): Chip => ({ label: `Change ${field}`, action: { type: "editPassenger", index: c.passengersConfirmed, field } }))];
      }
      case "ASSISTANCE": return [{ label: t("no"), action: { type: "assistance", items: [] } }, { label: "Wheelchair", action: { type: "assistance", items: ["wheelchair"] } }, { label: "Help boarding", action: { type: "assistance", items: ["boarding"] } }, { label: "Visual", action: { type: "assistance", items: ["visual"] } }, { label: "Hearing", action: { type: "assistance", items: ["hearing"] } }];
      case "PAYMENT": return ["EXPIRED", "FAILED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes((await this.d.booking(c.bookingId!)).status)
        ? [{ label: t("startOver"), action: { type: "command", name: "restart" } }] : [{ label: t("payNow"), action: { type: "command", name: "pay" } }];
      case "DONE": return [{ label: t("trips"), action: { type: "command", name: "trips" } }, { label: t("book"), action: { type: "command", name: "book" } }];
      default: return [];
    }
  }
}

export function matches(t: Trip, type: BookingContext["busType"], p: TripPreferences): boolean {
  if (type && type !== "ANY" && t.type !== type) return false;
  if (p.maxFarePaise && t.farePaise > p.maxFarePaise) return false;
  if ((p.lower || p.upper) && !/(^|_)AC_SLEEPER$/.test(t.type)) return false;
  if (p.toilet && !t.amenities.includes("toilet")) return false;
  if (p.charging && !t.amenities.includes("charging")) return false;
  if (p.tracking && !t.amenities.includes("tracking")) return false;
  return !p.accessible || t.accessibility.includes("wheelchair_access");
}
