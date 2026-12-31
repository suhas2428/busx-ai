import { searchCities } from "@/domain/cities";
import type { Amenity, CancellationTier, Facility, SeatInfo, Trip } from "@/domain/types";
import type { Prisma } from "@/generated/prisma/client";
import { sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { BusProvider } from "./types";

const include = { operator: true, route: true, boardingPoints: { orderBy: { offsetMin: "asc" } }, droppingPoints: { orderBy: { offsetMin: "asc" } } } satisfies Prisma.BusInclude;
type Row = Prisma.BusGetPayload<{ include: typeof include }>;

const roll = (s: string) => parseInt(sha256(s).slice(0, 8), 16) % 100;
/** Simulated occupancy: the same trip always shows the same pre-sold seats. */
const presold = (tripId: string, seat: string) => roll(`${tripId}:${seat}`) < 20 + (roll(tripId) % 35);

const split = (tripId: string) => {
  const i = tripId.lastIndexOf("~");
  return { busId: tripId.slice(0, i), date: tripId.slice(i + 1) };
};
const at = (date: string, min: number) => new Date(Date.parse(`${date}T00:00:00+05:30`) + min * 60_000);

async function claimed(tripIds: string[]) {
  const locks = await db.seatLock.findMany({
    where: { tripId: { in: tripIds }, OR: [{ status: "CONSUMED" }, { status: "ACTIVE", expiresAt: { gt: new Date() } }] },
    select: { tripId: true, seatNumber: true, status: true },
  });
  return new Map(locks.map((l) => [`${l.tripId}:${l.seatNumber}`, l.status]));
}

function toTrip(b: Row, date: string, seatsAvailable: number): Trip {
  const departs = at(date, b.departureMin);
  const arrives = new Date(departs.getTime() + b.durationMin * 60_000);
  const point = (base: Date) => (p: Row["boardingPoints"][number]) => ({
    id: p.id, name: p.name, landmark: p.landmark, stepFree: p.stepFree, time: new Date(base.getTime() + p.offsetMin * 60_000).toISOString(),
  });
  return {
    id: `${b.id}~${date}`, providerName: "Sample inventory", isDemo: true,
    operator: { id: b.operatorId, name: b.operator.name, contactPhone: b.operator.contactPhone },
    sourceId: b.route.sourceId, destinationId: b.route.destinationId, travelDate: date, type: b.type,
    departsAt: departs.toISOString(), arrivesAt: arrives.toISOString(), durationMin: b.durationMin,
    farePaise: b.farePaise, seatsAvailable, rating: null,
    amenities: b.amenities as Amenity[], accessibility: b.accessibility as Facility[],
    boardingPoints: b.boardingPoints.map(point(departs)), droppingPoints: b.droppingPoints.map(point(arrives)),
    cancellation: b.cancellation as unknown as CancellationTier[],
    requires: { gender: b.requiresGender, idProof: b.requiresIdProof },
  };
}

/** Development inventory. Every operator is a labelled sample, not a real company. */
export const mockBusProvider: BusProvider = {
  name: "Sample inventory",
  isDemo: true,

  async searchCities(q) { return searchCities(q); },

  async searchTrips(q) {
    const buses = await db.bus.findMany({
      where: { route: { sourceId: q.sourceId, destinationId: q.destinationId } },
      include: { ...include, seats: { select: { number: true } } }, orderBy: [{ departureMin: "asc" }, { id: "asc" }],
    });
    const ids = buses.map((b) => `${b.id}~${q.date}`);
    const taken = await claimed(ids);
    // Boarding needs time: hide buses leaving in the next 30 minutes.
    const cutoff = Date.now() + 30 * 60_000;
    return buses
      .map((b) => {
        const id = `${b.id}~${q.date}`;
        return toTrip(b, q.date, b.seats.filter((s) => !presold(id, s.number) && !taken.has(`${id}:${s.number}`)).length);
      })
      .filter((t) => t.seatsAvailable >= q.passengers && Date.parse(t.departsAt) > cutoff);
  },

  async getTrip(tripId) {
    const { busId, date } = split(tripId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const b = await db.bus.findUnique({ where: { id: busId }, include });
    if (!b) return null;
    const seats = await this.getSeats(tripId);
    return toTrip(b, date, seats.filter((s) => s.state === "available").length);
  },

  async getSeats(tripId) {
    const { busId } = split(tripId);
    const [bus, taken] = await Promise.all([
      db.bus.findUnique({ where: { id: busId }, select: { farePaise: true, seats: { orderBy: [{ deck: "asc" }, { row: "asc" }, { col: "asc" }] } } }),
      claimed([tripId]),
    ]);
    if (!bus) throw new AppError("TRIP_NOT_FOUND", "This bus is no longer listed. Choose another bus.", 404);
    return bus.seats.map((s): SeatInfo => {
      const lock = taken.get(`${tripId}:${s.number}`);
      return {
        number: s.number, deck: s.deck, row: s.row, col: s.col, position: s.position, ladiesOnly: s.ladiesOnly, farePaise: bus.farePaise,
        state: presold(tripId, s.number) || lock === "CONSUMED" ? "booked" : lock ? "locked" : "available",
      };
    });
  },

  // The booking service records holds in SeatLock, which is this provider's source of truth.
  async lockSeats({ tripId, seats, minutes }) {
    if (seats.some((s) => presold(tripId, s))) throw new AppError("SEAT_TAKEN", "One of those seats is already booked. Choose another seat.", 409);
    return { expiresAt: new Date(Date.now() + minutes * 60_000) };
  },
  async releaseSeats() {},
  async confirm({ reference }) { return { providerRef: `SAMPLE-${reference}`, pnr: `DEMO${reference.slice(-6)}` }; },
  async getBooking(reference) {
    const b = await db.booking.findUnique({ where: { reference }, select: { providerRef: true, pnr: true } });
    return b?.providerRef ? { state: "CONFIRMED", providerRef: b.providerRef, pnr: b.pnr } : { state: "NOT_FOUND" };
  },
  async cancel() {},
};
