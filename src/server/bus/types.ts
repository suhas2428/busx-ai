import type { City } from "@/domain/cities";
import type { SearchQuery, SeatInfo, Trip } from "@/domain/types";

export interface ConfirmRequest {
  /** Our reference. Providers must treat repeats of it as the same booking. */
  reference: string;
  tripId: string;
  boardingPointId: string;
  droppingPointId: string;
  passengers: { seat: string; name: string; age: number; gender?: string; phone?: string; email?: string; idProof?: string; assistance: string[] }[];
  amountPaise: number;
}
export type ProviderBooking = { state: "CONFIRMED"; providerRef: string; pnr: string | null } | { state: "PENDING" } | { state: "NOT_FOUND" };

export interface BusProvider {
  readonly name: string;
  readonly isDemo: boolean;
  searchCities(query: string): Promise<City[]>;
  searchTrips(q: SearchQuery): Promise<Trip[]>;
  getTrip(tripId: string): Promise<Trip | null>;
  /** Layout and live availability together, so they cannot disagree. */
  getSeats(tripId: string): Promise<SeatInfo[]>;
  /** Holds seats. Calling it again for the same reference extends the hold. */
  lockSeats(r: { reference: string; tripId: string; seats: string[]; minutes: number }): Promise<{ expiresAt: Date }>;
  releaseSeats(r: { reference: string; tripId: string }): Promise<void>;
  confirm(r: ConfirmRequest): Promise<{ providerRef: string; pnr: string | null }>;
  /** Used to find out what really happened after a timeout or error. */
  getBooking(reference: string): Promise<ProviderBooking>;
  cancel(r: { reference: string; providerRef: string }): Promise<void>;
}
