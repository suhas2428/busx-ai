import { db } from "@/lib/db";
import { busProvider } from "@/server/bus";
import { signDemoPayment } from "@/server/payments";
import * as svc from "@/server/booking/service";

export const inDays = (n: number) => new Date(Date.now() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
export const newUser = () => db.user.create({ data: {} });
export const person = (o = {}) => ({ name: "Asha Raman", age: 34, gender: "female" as const, phone: "9876543210", ...o });

let day = 10;
/** Each test gets its own date so seats never clash between tests. */
export async function trip(index = 4) {
  const date = inDays(day++ % 40 + 5);
  const trips = await busProvider().searchTrips({ sourceId: "chennai", destinationId: "bengaluru", date, passengers: 1 });
  return trips[index];
}
export async function freeSeats(tripId: string, n: number) {
  return (await busProvider().getSeats(tripId)).filter((s) => s.state === "available" && !s.ladiesOnly).slice(0, n).map((s) => s.number);
}
export async function ready(o: { seats?: number } = {}) {
  const user = await newUser();
  const t = await trip();
  const { bookingId } = await svc.selectTrip({ userId: user.id, conversationId: null, tripId: t.id, language: "en" });
  await svc.setPoints(bookingId, user.id, t.boardingPoints[0].id, t.droppingPoints[2].id);
  const seats = await freeSeats(t.id, o.seats ?? 1);
  await svc.lockSeats(bookingId, user.id, seats);
  await svc.setPassengers(bookingId, user.id, seats.map((_, i) => person(i ? { phone: undefined } : {})));
  return { user, t, bookingId, seats };
}
export async function pay(bookingId: string, userId: string) {
  const o = await svc.createPaymentOrder(bookingId, userId);
  const signed = signDemoPayment(o.orderId);
  await svc.verifyPayment({ bookingId, userId, ...signed });
  return signed;
}
export const status = async (id: string) => (await db.booking.findUniqueOrThrow({ where: { id } })).status;
