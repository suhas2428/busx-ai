import type { LanguageCode } from "./languages";

export const BUS_TYPES = ["AC_SLEEPER", "NON_AC_SLEEPER", "AC_SEMI_SLEEPER", "NON_AC_SEMI_SLEEPER", "AC_SEATER", "NON_AC_SEATER"] as const;
export type BusType = (typeof BUS_TYPES)[number];

export const AMENITIES = ["toilet", "charging", "tracking", "wifi", "water", "blanket"] as const;
export type Amenity = (typeof AMENITIES)[number];

export const FACILITIES = ["wheelchair_access", "boarding_assistance", "priority_seating", "audio_announcements"] as const;
export type Facility = (typeof FACILITIES)[number];

export const ASSISTANCE = ["wheelchair", "boarding", "lower_berth", "visual", "hearing", "other"] as const;
export type Assistance = (typeof ASSISTANCE)[number];

export interface StopPoint { id: string; name: string; landmark: string; time: string; stepFree: boolean }
export interface CancellationTier { hoursBefore: number; refundPercent: number }

export interface Trip {
  id: string;
  providerName: string;
  isDemo: boolean;
  operator: { id: string; name: string; contactPhone: string | null };
  sourceId: string;
  destinationId: string;
  travelDate: string;
  type: BusType;
  /** ISO instants. */
  departsAt: string;
  arrivesAt: string;
  durationMin: number;
  farePaise: number;
  seatsAvailable: number;
  /** Only present when the provider verifies ratings. */
  rating: number | null;
  amenities: Amenity[];
  /** Only facilities the provider has confirmed. */
  accessibility: Facility[];
  boardingPoints: StopPoint[];
  droppingPoints: StopPoint[];
  cancellation: CancellationTier[];
  requires: { gender: boolean; idProof: boolean };
}

export type SeatState = "available" | "booked" | "locked";
export interface SeatInfo {
  number: string;
  deck: "LOWER" | "UPPER" | "SINGLE";
  row: number;
  col: number;
  position: "WINDOW" | "AISLE";
  ladiesOnly: boolean;
  state: SeatState;
  farePaise: number;
}

export interface PassengerInput {
  name?: string;
  age?: number;
  gender?: "male" | "female" | "other";
  phone?: string;
  email?: string;
  idProof?: string;
  emergencyContact?: string;
  assistance?: Assistance[];
}

export interface TimeRange { from: number; to: number; label: TimeLabel }
export type TimeLabel = "early" | "morning" | "afternoon" | "evening" | "night" | "any" | "exact";

/** Minutes from midnight. Night runs past midnight, so `to` can exceed 1440. */
export const TIME_RANGES: Record<Exclude<TimeLabel, "exact">, TimeRange> = {
  early: { from: 240, to: 420, label: "early" },
  morning: { from: 360, to: 720, label: "morning" },
  afternoon: { from: 720, to: 1020, label: "afternoon" },
  evening: { from: 1020, to: 1230, label: "evening" },
  night: { from: 1200, to: 1680, label: "night" },
  any: { from: 0, to: 1440, label: "any" },
};

export function inRange(min: number, r: TimeRange): boolean {
  return (min >= r.from && min <= r.to) || (min + 1440 >= r.from && min + 1440 <= r.to);
}

export interface TripPreferences {
  maxFarePaise?: number;
  window?: boolean;
  lower?: boolean;
  upper?: boolean;
  toilet?: boolean;
  charging?: boolean;
  tracking?: boolean;
  accessible?: boolean;
}

export type SortKey = "departure" | "price" | "duration";

export interface SearchQuery {
  sourceId: string;
  destinationId: string;
  date: string;
  passengers: number;
}

export type { LanguageCode };
