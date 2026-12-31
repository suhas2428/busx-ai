import type { LanguageCode } from "@/domain/languages";
import type { Assistance, BusType, TimeRange, TripPreferences } from "@/domain/types";

export type Intent =
  | "book" | "repeat" | "help" | "restart" | "more" | "cheaper" | "earliest" | "fastest" | "details" | "compare" | "change"
  | "back" | "slower" | "faster" | "where" | "pause"
  | "cancel" | "trips" | "ticket" | "boardInfo" | "arrival" | "seatInfo" | "policy" | "pay" | "remove" | "listSeats";

/** What the passenger seems to mean. Nothing here has been acted on or trusted yet. */
export interface Nlu {
  yes?: boolean;
  no?: boolean;
  intent?: Intent;
  language?: LanguageCode;
  /** City ids. More than one means the name is ambiguous. */
  source?: string[];
  destination?: string[];
  /** A city with no clue whether it is the start or the end. */
  city?: string[];
  /** Probably misheard: must be confirmed. */
  guess?: string;
  date?: string;
  time?: TimeRange;
  count?: number;
  /** A bare number or ordinal, whose meaning depends on the question asked. */
  number?: number;
  busType?: BusType | "ANY";
  /** Comfort level named without saying AC or non-AC, or the reverse. */
  busBase?: "SLEEPER" | "SEMI_SLEEPER" | "SEATER";
  ac?: boolean;
  prefs?: TripPreferences;
  seat?: string;
  seatKind?: "window" | "lower" | "upper";
  gender?: "male" | "female" | "other";
  assistance?: Assistance[];
  /** "Any one", "you choose". */
  anything?: boolean;
  field?: "name" | "age" | "phone" | "gender";
}
export interface NluInput { text: string; lang: LanguageCode; step: string; today: string }
