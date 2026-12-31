import { z } from "zod";
import { BUS_TYPES, ASSISTANCE, type PassengerInput, type SortKey, type TimeRange, type Trip, type TripPreferences } from "@/domain/types";
import { LANGUAGE_CODES, type LanguageCode } from "@/domain/languages";

export type Step =
  | "LANGUAGE" | "START" | "SOURCE" | "DESTINATION" | "CONFIRM_ROUTE" | "DATE" | "CONFIRM_DATE" | "TIME" | "PASSENGERS" | "BUS_TYPE" | "PREFERENCES"
  | "RESULTS" | "BOARDING" | "DROPPING" | "CONFIRM_POINTS" | "SEATS" | "PASSENGER" | "CONFIRM_PASSENGER" | "ASSISTANCE" | "SUMMARY" | "PAYMENT" | "DONE";

/** A question waiting for a yes or no. Nothing important happens without one. */
export type Pending =
  | { kind: "city"; role: "source" | "destination"; ids: string[] }
  | { kind: "seat"; seat: string }
  | { kind: "hold" }
  | { kind: "ac"; base: "SLEEPER" | "SEMI_SLEEPER" | "SEATER" }
  | { kind: "base"; ac: boolean }
  | { kind: "cancel"; bookingId: string; refundPaise: number };

/** Everything known about the journey so far. Stored encrypted, because it includes passenger details. */
export interface BookingContext {
  language: LanguageCode;
  languageSet: boolean;
  started: boolean;
  source: string | null;
  destination: string | null;
  routeConfirmed: boolean;
  travelDate: string | null;
  dateConfirmed: boolean;
  departureTimeRange: TimeRange | null;
  passengerCount: number | null;
  busType: (typeof BUS_TYPES)[number] | "ANY" | null;
  preferences: TripPreferences;
  prefsAsked: boolean;
  /** Trip ids in the order last shown. "The second one" is looked up here, never guessed. */
  order: string[];
  searched: boolean;
  shown: number;
  sort: SortKey;
  selectedBusId: string | null;
  bookingId: string | null;
  boardingPoint: string | null;
  droppingPoint: string | null;
  pointsConfirmed: boolean;
  selectedSeats: string[];
  seatsHeld: boolean;
  passengers: PassengerInput[];
  passengersConfirmed: number;
  assistanceAsked: boolean;
  summaryConfirmed: boolean;
  completed: boolean;
  pending: Pending | null;
  /** Answers in a row that did not help. After the first, the choices are read out. */
  misses: number;
}

export const newContext = (language: LanguageCode = "en", languageSet = false): BookingContext => ({
  language, languageSet, started: false, source: null, destination: null, routeConfirmed: false, travelDate: null, dateConfirmed: false, departureTimeRange: null,
  passengerCount: null, busType: null, preferences: {}, prefsAsked: false, order: [], searched: false, shown: 0, sort: "departure", selectedBusId: null, bookingId: null,
  boardingPoint: null, droppingPoint: null, pointsConfirmed: false, selectedSeats: [], seatsHeld: false, passengers: [], passengersConfirmed: 0, assistanceAsked: false,
  summaryConfirmed: false, completed: false, pending: null, misses: 0,
});

export type PassengerField = "name" | "age" | "gender" | "phone" | "idProof";
export function missingField(p: PassengerInput | undefined, index: number, needs: { gender: boolean; idProof: boolean }, ladiesSeat: boolean): PassengerField | null {
  if (!p?.name) return "name";
  if (p.age === undefined) return "age";
  if ((needs.gender || ladiesSeat) && !p.gender) return "gender";
  if (index === 0 && !p.phone) return "phone";
  if (needs.idProof && !p.idProof) return "idProof";
  return null;
}

/** The workflow is a function of what is known: the first gap is the next question. */
export function stepOf(c: BookingContext): Step {
  if (!c.languageSet) return "LANGUAGE";
  if (!c.started) return "START";
  if (!c.source) return "SOURCE";
  if (!c.destination) return "DESTINATION";
  if (!c.routeConfirmed) return "CONFIRM_ROUTE";
  if (!c.travelDate) return "DATE";
  if (!c.dateConfirmed) return "CONFIRM_DATE";
  if (!c.departureTimeRange) return "TIME";
  if (!c.passengerCount) return "PASSENGERS";
  if (!c.busType) return "BUS_TYPE";
  if (!c.prefsAsked) return "PREFERENCES";
  if (!c.selectedBusId) return "RESULTS";
  if (!c.boardingPoint) return "BOARDING";
  if (!c.droppingPoint) return "DROPPING";
  if (!c.pointsConfirmed) return "CONFIRM_POINTS";
  if (!c.seatsHeld) return "SEATS";
  if (c.passengersConfirmed < c.passengerCount) return "PASSENGER";
  if (!c.assistanceAsked) return "ASSISTANCE";
  if (!c.summaryConfirmed) return "SUMMARY";
  return c.completed ? "DONE" : "PAYMENT";
}

/** Forgets everything that depended on the bus, keeping the traveller's own details. */
export function clearSelection(c: BookingContext) {
  Object.assign(c, { selectedBusId: null, bookingId: null, boardingPoint: null, droppingPoint: null, pointsConfirmed: false, selectedSeats: [], seatsHeld: false, passengersConfirmed: 0, assistanceAsked: false, summaryConfirmed: false, pending: null });
}
export function clearSearch(c: BookingContext) {
  clearSelection(c);
  Object.assign(c, { order: [], searched: false, shown: 0 });
}

const Passenger = z.object({
  name: z.string().max(80).optional(), age: z.number().optional(), gender: z.enum(["male", "female", "other"]).optional(), phone: z.string().max(20).optional(),
  email: z.string().max(120).optional(), idProof: z.string().max(40).optional(), emergencyContact: z.string().max(20).optional(), assistance: z.array(z.enum(ASSISTANCE)).optional(),
});
const TimeLabelEnum = z.enum(["early", "morning", "afternoon", "evening", "night", "any"]);
const Prefs = z.object({ maxFarePaise: z.number().int().positive().optional(), window: z.boolean().optional(), lower: z.boolean().optional(), upper: z.boolean().optional(), toilet: z.boolean().optional(), charging: z.boolean().optional(), tracking: z.boolean().optional(), accessible: z.boolean().optional() });

/** Speech, typing and every on-screen control arrive as one of these. */
export const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string().trim().min(1).max(500), confidence: z.number().min(0).max(1).optional(), /** Other things the recogniser may have heard, best first. */ guesses: z.array(z.string().max(500)).max(5).optional(), spoken: z.boolean().default(false) }),
  z.object({ type: z.literal("setLanguage"), code: z.enum(LANGUAGE_CODES) }),
  z.object({
    type: z.literal("search"), source: z.string(), destination: z.string(), date: z.iso.date(), time: TimeLabelEnum.default("any"),
    passengers: z.number().int().min(1).max(6), busType: z.enum([...BUS_TYPES, "ANY"]).default("ANY"), preferences: Prefs.default({}),
  }),
  z.object({ type: z.literal("answer"), yes: z.boolean() }),
  z.object({ type: z.literal("pick"), what: z.enum(["source", "destination", "time", "passengers", "busType", "date", "base", "ac"]), value: z.string().max(40) }),
  z.object({ type: z.literal("command"), name: z.enum(["book", "repeat", "help", "restart", "more", "trips", "refresh", "skip", "pay", "back", "slower", "faster", "where", "pause"]) }),
  z.object({ type: z.literal("sort"), by: z.enum(["departure", "price", "duration"]) }),
  z.object({ type: z.literal("filter"), time: TimeLabelEnum.optional(), busType: z.enum([...BUS_TYPES, "ANY"]).optional(), preferences: Prefs.optional() }),
  z.object({ type: z.literal("selectTrip"), tripId: z.string().max(200) }),
  z.object({ type: z.literal("setPoints"), boarding: z.string().optional(), dropping: z.string().optional(), confirm: z.boolean().default(false) }),
  z.object({ type: z.literal("toggleSeat"), seat: z.string().max(5) }),
  z.object({ type: z.literal("holdSeats") }),
  z.object({ type: z.literal("setPassengers"), passengers: z.array(Passenger).min(1).max(6) }),
  z.object({ type: z.literal("editPassenger"), index: z.number().int().min(0).max(5), field: z.enum(["name", "age", "phone", "gender"]) }),
  z.object({ type: z.literal("assistance"), items: z.array(z.enum(ASSISTANCE)) }),
  z.object({ type: z.literal("gender"), value: z.enum(["male", "female", "other"]) }),
  z.object({ type: z.literal("edit"), target: z.enum(["route", "date", "time", "passengers", "busType", "bus", "points", "seats", "details"]) }),
]);
export type Action = z.output<typeof ActionSchema>;
export type ActionInput = z.input<typeof ActionSchema>;

export interface Chip { label: string; action: ActionInput }
export interface Reply {
  text: string;
  /** Language the text is actually in, so it is pronounced and announced correctly. */
  textLang: LanguageCode;
  chips: Chip[];
  step: Step;
  /** Something the browser should do next. */
  effect?: "openTrips" | "openTicket" | "openCheckout" | "slower" | "faster" | "pause";
  /** The kind of answer wanted, so that a phone number given in pieces is heard to the end. */
  expect?: "digits" | "name";
  /** The guess that was used, when it was not the recogniser's first. */
  heard?: string;
}
export type { Trip };
