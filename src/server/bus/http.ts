import { z } from "zod";
import { searchCities } from "@/domain/cities";
import { AMENITIES, BUS_TYPES, FACILITIES, type SeatInfo, type Trip } from "@/domain/types";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { tracked } from "@/lib/health";
import type { BusProvider, ProviderBooking } from "./types";

/**
 * Adapter for a contracted bus inventory partner.
 *
 * It expects the JSON contract below. Partners name their fields differently, so
 * going live means mapping the partner's responses here; nothing outside this file changes.
 *
 *   GET    /trips?source&destination&date&passengers   → Trip[]
 *   GET    /trips/:id                                   → Trip
 *   GET    /trips/:id/seats                             → Seat[]
 *   PUT    /holds/:reference   {tripId, seats, minutes} → {expiresAt}
 *   DELETE /holds/:reference
 *   PUT    /bookings/:reference  ConfirmRequest         → {providerRef, pnr}
 *   GET    /bookings/:reference                         → {state, providerRef?, pnr?}
 *   DELETE /bookings/:reference
 *
 * Expected statuses: 404 unknown, 409 seat taken, 422 booking rejected.
 */
const Point = z.object({ id: z.string(), name: z.string(), landmark: z.string().default(""), time: z.iso.datetime({ offset: true }), stepFree: z.boolean().default(false) });
const known = <T extends string>(list: readonly T[]) => z.array(z.string()).default([]).transform((v) => v.filter((x): x is T => (list as readonly string[]).includes(x)));
const TripDto = z.object({
  id: z.string(), operator: z.object({ id: z.string(), name: z.string(), contactPhone: z.string().nullable().default(null) }),
  sourceId: z.string(), destinationId: z.string(), travelDate: z.iso.date(), type: z.enum(BUS_TYPES),
  departsAt: z.iso.datetime({ offset: true }), arrivesAt: z.iso.datetime({ offset: true }), durationMin: z.number().int().positive(),
  farePaise: z.number().int().positive(), seatsAvailable: z.number().int().min(0), rating: z.number().min(0).max(5).nullable().default(null),
  amenities: known(AMENITIES), accessibility: known(FACILITIES), boardingPoints: z.array(Point).min(1), droppingPoints: z.array(Point).min(1),
  cancellation: z.array(z.object({ hoursBefore: z.number(), refundPercent: z.number().min(0).max(100) })),
  requires: z.object({ gender: z.boolean(), idProof: z.boolean() }).default({ gender: true, idProof: false }),
});
const SeatDto = z.object({
  number: z.string(), deck: z.enum(["LOWER", "UPPER", "SINGLE"]), row: z.number().int(), col: z.number().int(), position: z.enum(["WINDOW", "AISLE"]),
  ladiesOnly: z.boolean().default(false), state: z.enum(["available", "booked", "locked"]), farePaise: z.number().int().positive(),
});
const BookingDto = z.discriminatedUnion("state", [
  z.object({ state: z.literal("CONFIRMED"), providerRef: z.string(), pnr: z.string().nullable() }),
  z.object({ state: z.literal("PENDING") }), z.object({ state: z.literal("NOT_FOUND") }),
]);

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const { BUS_PROVIDER_URL, BUS_PROVIDER_API_KEY } = env();
  return tracked("bus-provider", async () => {
    const r = await fetch(`${BUS_PROVIDER_URL!.replace(/\/$/, "")}${path}`, {
      method, signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${BUS_PROVIDER_API_KEY}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.status === 404) return null;
    if (r.status === 409) throw new AppError("SEAT_TAKEN", "One of those seats was just taken. Choose another seat.", 409);
    if (r.status === 422) throw new AppError("PROVIDER_REJECTED", "The bus operator did not accept this booking.", 422);
    if (!r.ok) throw new Error(`Bus provider returned ${r.status}`);
    return r.status === 204 ? null : r.json();
  });
}
const id = encodeURIComponent;
const trip = (d: z.output<typeof TripDto>): Trip => ({ ...d, providerName: "Partner inventory", isDemo: false });

export const httpBusProvider: BusProvider = {
  name: "Partner inventory",
  isDemo: false,
  async searchCities(q) { return searchCities(q); },
  async searchTrips(q) {
    const qs = new URLSearchParams({ source: q.sourceId, destination: q.destinationId, date: q.date, passengers: String(q.passengers) });
    return z.array(TripDto).parse((await call("GET", `/trips?${qs}`)) ?? []).map(trip);
  },
  async getTrip(t) { const r = await call("GET", `/trips/${id(t)}`); return r ? trip(TripDto.parse(r)) : null; },
  async getSeats(t): Promise<SeatInfo[]> { return z.array(SeatDto).parse((await call("GET", `/trips/${id(t)}/seats`)) ?? []); },
  async lockSeats({ reference, ...body }) {
    return { expiresAt: new Date(z.object({ expiresAt: z.string() }).parse(await call("PUT", `/holds/${id(reference)}`, body)).expiresAt) };
  },
  async releaseSeats({ reference }) { await call("DELETE", `/holds/${id(reference)}`); },
  async confirm(r) { return z.object({ providerRef: z.string(), pnr: z.string().nullable() }).parse(await call("PUT", `/bookings/${id(r.reference)}`, r)); },
  async getBooking(ref): Promise<ProviderBooking> { return BookingDto.parse((await call("GET", `/bookings/${id(ref)}`)) ?? { state: "NOT_FOUND" }); },
  async cancel({ reference }) { await call("DELETE", `/bookings/${id(reference)}`); },
};
