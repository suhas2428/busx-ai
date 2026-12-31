import { Prisma, type Booking, type Payment } from "@/generated/prisma/client";
import type { BookingStatus } from "@/generated/prisma/enums";
import { canTransition, EDITABLE } from "@/domain/stateMachine";
import type { CancellationTier, PassengerInput, Trip } from "@/domain/types";
import { decryptOpt, encrypt, encryptOpt, decrypt, reference } from "@/lib/crypto";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { log } from "@/lib/logger";
import { getSettings } from "@/lib/settings";
import { busProvider } from "../bus";
import { paymentGateway } from "../payments";
import { PassengerSchema } from "./validation";

type Tx = Prisma.TransactionClient;
const MAX_HOLD_MIN = 45;
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const json = (v: unknown) => v as Prisma.InputJsonValue;

/**
 * Moves a booking between states. The WHERE clause includes the old state, so when two
 * requests race exactly one wins; the other gets `false`.
 */
async function move(tx: Tx, id: string, from: BookingStatus, to: BookingStatus, data: Prisma.BookingUpdateManyMutationInput = {}, note?: string): Promise<boolean> {
  if (!canTransition(from, to)) throw new Error(`Illegal booking transition ${from} → ${to}`);
  const r = await tx.booking.updateMany({ where: { id, status: from }, data: { ...data, status: to } });
  if (r.count) await tx.bookingEvent.create({ data: { bookingId: id, from, to, note } });
  return r.count === 1;
}
async function mustMove(...a: Parameters<typeof move>) {
  if (!(await move(...a))) throw new AppError("BOOKING_CHANGED", "This booking was just updated somewhere else. Reload to see the latest.", 409);
}

async function owned(id: string, userId: string): Promise<Booking> {
  const b = await db.booking.findFirst({ where: { id, userId } });
  if (!b) throw notFound("This booking");
  return b;
}
function assertEditable(b: Booking) {
  if (b.status === "EXPIRED") throw new AppError("BOOKING_EXPIRED", "The seat hold ended. Choose seats again to continue.", 409);
  if (!EDITABLE.includes(b.status)) throw new AppError("NOT_EDITABLE", "This booking can no longer be changed.", 409);
}

/** Steps a booking back to BUS_SELECTED through legal states, voiding any unpaid order. */
async function rewind(tx: Tx, b: Booking) {
  let s = b.status;
  if (s === "PAYMENT_PENDING") {
    await tx.payment.updateMany({ where: { bookingId: b.id, status: "CREATED" }, data: { status: "FAILED", failureReason: "Replaced: booking was edited" } });
    await mustMove(tx, b.id, s, "PASSENGER_DETAILS_COMPLETED"); s = "PASSENGER_DETAILS_COMPLETED";
  }
  if (s === "PASSENGER_DETAILS_COMPLETED" || s === "SEAT_LOCKED") await mustMove(tx, b.id, s, "BUS_SELECTED", { lockExpiresAt: null });
  await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "ACTIVE" }, data: { status: "RELEASED" } });
}

export async function selectTrip(a: { userId: string; conversationId: string | null; tripId: string; language: string }): Promise<{ bookingId: string; trip: Trip }> {
  if (!(await getSettings()).bookingsEnabled) throw new AppError("BOOKINGS_PAUSED", "New bookings are paused for maintenance. Try again later.", 503);
  const provider = busProvider();
  const trip = await provider.getTrip(a.tripId);
  if (!trip || Date.parse(trip.departsAt) < Date.now()) throw new AppError("TRIP_NOT_FOUND", "That bus is no longer available. Choose another bus.", 404);

  const old = a.conversationId ? await db.booking.findUnique({ where: { conversationId: a.conversationId } }) : null;
  if (old) {
    if (old.status === "BUS_SELECTED" && old.tripId === a.tripId) return { bookingId: old.id, trip };
    await db.$transaction(async (tx) => {
      if (EDITABLE.includes(old.status)) {
        await rewind(tx, old);
        await mustMove(tx, old.id, old.status === "SEARCHING" ? "SEARCHING" : "BUS_SELECTED", "CANCELLED", {}, "Passenger chose another bus");
      }
      await tx.booking.update({ where: { id: old.id }, data: { conversationId: null } });
    });
    if (old.lockExpiresAt) await provider.releaseSeats({ reference: old.reference, tripId: old.tripId }).catch((e) => log.warn("release.failed", { error: e }));
  }
  const b = await db.$transaction(async (tx) => {
    const created = await tx.booking.create({
      data: {
        reference: reference("BX"), userId: a.userId, conversationId: a.conversationId, language: a.language, tripId: trip.id, trip: json(trip), providerName: provider.name,
        isDemo: provider.isDemo || paymentGateway().isDemo, sourceId: trip.sourceId, destinationId: trip.destinationId, travelDate: trip.travelDate, departsAt: new Date(trip.departsAt),
      },
    });
    await mustMove(tx, created.id, "SEARCHING", "BUS_SELECTED");
    return created;
  });
  return { bookingId: b.id, trip };
}

export async function setPoints(bookingId: string, userId: string, boardingId: string, droppingId: string) {
  const b = await owned(bookingId, userId);
  assertEditable(b);
  const trip = b.trip as unknown as Trip;
  const boarding = trip.boardingPoints.find((p) => p.id === boardingId);
  const dropping = trip.droppingPoints.find((p) => p.id === droppingId);
  if (!boarding || !dropping) throw new AppError("INVALID_POINT", "Choose a stop from this bus's list.", 422);
  await db.booking.update({ where: { id: b.id }, data: { boardingPoint: json(boarding), droppingPoint: json(dropping) } });
}

export async function lockSeats(bookingId: string, userId: string, seats: string[]): Promise<{ expiresAt: Date; totalPaise: number }> {
  const b = await owned(bookingId, userId);
  if (new Set(seats).size !== seats.length || !seats.length || seats.length > 6) throw new AppError("INVALID_SEATS", "Choose between 1 and 6 different seats.", 422);
  assertEditable(b);
  const provider = busProvider();
  const map = await provider.getSeats(b.tripId);
  const chosen = seats.map((n) => map.find((s) => s.number === n));
  if (chosen.some((s) => !s)) throw new AppError("INVALID_SEATS", "One of those seats is not on this bus.", 422);
  const { seatHoldMinutes, serviceFeePaise } = await getSettings();
  const expiresAt = new Date(Date.now() + seatHoldMinutes * 60_000);

  try {
    await db.$transaction(async (tx) => {
      await rewind(tx, b);
      // Lapsed holds stop counting only when someone else asks for the seat.
      await tx.seatLock.updateMany({ where: { tripId: b.tripId, seatNumber: { in: seats }, status: "ACTIVE", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
      await tx.seatLock.createMany({ data: seats.map((seatNumber) => ({ tripId: b.tripId, seatNumber, bookingId: b.id, expiresAt })) });
    });
  } catch (e) {
    if (isUnique(e)) throw new AppError("SEAT_TAKEN", "One of those seats was just taken by someone else. Choose another seat.", 409);
    throw e;
  }
  try {
    const held = await provider.lockSeats({ reference: b.reference, tripId: b.tripId, seats, minutes: seatHoldMinutes });
    const until = held.expiresAt < expiresAt ? held.expiresAt : expiresAt;
    const farePaise = chosen.reduce((n, s) => n + s!.farePaise, 0);
    const feePaise = serviceFeePaise * seats.length;
    await db.$transaction(async (tx) => {
      if (until < expiresAt) await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "ACTIVE" }, data: { expiresAt: until } });
      // Passengers are tied to seats, so changing seats clears them from the booking.
      await tx.passenger.deleteMany({ where: { bookingId: b.id } });
      await mustMove(tx, b.id, "BUS_SELECTED", "SEAT_LOCKED", { seats, farePaise, feePaise, totalPaise: farePaise + feePaise, lockExpiresAt: until });
    });
    return { expiresAt: until, totalPaise: farePaise + feePaise };
  } catch (e) {
    await db.seatLock.updateMany({ where: { bookingId: b.id, status: "ACTIVE" }, data: { status: "RELEASED" } });
    throw e;
  }
}

/** Gives up an unpaid booking and frees its seats at once. Paid bookings are left alone. */
export async function abandon(bookingId: string, userId: string) {
  const b = await owned(bookingId, userId);
  if (!EDITABLE.includes(b.status)) return;
  await db.$transaction(async (tx) => {
    await rewind(tx, b);
    await mustMove(tx, b.id, b.status === "SEARCHING" ? "SEARCHING" : "BUS_SELECTED", "CANCELLED", { conversationId: null } as never, "Passenger changed the journey");
  });
  if (b.lockExpiresAt) await busProvider().releaseSeats({ reference: b.reference, tripId: b.tripId }).catch((e) => log.warn("release.failed", { error: e }));
}

/** WCAG 2.2.1: people who need more time can ask for it, up to a fair limit for other passengers. */
export async function extendHold(bookingId: string, userId: string): Promise<{ expiresAt: Date }> {
  const b = await owned(bookingId, userId);
  if (!b.lockExpiresAt || b.lockExpiresAt < new Date() || !EDITABLE.includes(b.status)) throw new AppError("BOOKING_EXPIRED", "The seat hold has already ended. Choose seats again.", 409);
  const first = await db.seatLock.findFirst({ where: { bookingId, status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  const cap = (first?.createdAt.getTime() ?? 0) + MAX_HOLD_MIN * 60_000;
  const want = Math.min(Date.now() + (await getSettings()).seatHoldMinutes * 60_000, cap);
  if (want <= b.lockExpiresAt.getTime() + 30_000) throw new AppError("HOLD_LIMIT", `Seats can be held for ${MAX_HOLD_MIN} minutes at most. Finish payment, or choose seats again.`, 409);
  const { expiresAt } = await busProvider().lockSeats({ reference: b.reference, tripId: b.tripId, seats: b.seats, minutes: Math.floor((want - Date.now()) / 60_000) });
  await db.$transaction([
    db.seatLock.updateMany({ where: { bookingId, status: "ACTIVE" }, data: { expiresAt } }),
    db.booking.update({ where: { id: bookingId }, data: { lockExpiresAt: expiresAt } }),
  ]);
  return { expiresAt };
}

export async function setPassengers(bookingId: string, userId: string, input: PassengerInput[]) {
  const b = await owned(bookingId, userId);
  assertEditable(b);
  if (!b.lockExpiresAt || b.lockExpiresAt < new Date()) { await expire(b); throw new AppError("BOOKING_EXPIRED", "The seat hold ended. Choose seats again to continue.", 409); }
  const trip = b.trip as unknown as Trip;
  if (input.length !== b.seats.length) throw new AppError("INVALID_PASSENGERS", `Enter details for all ${b.seats.length} passengers.`, 422);
  const ladies = new Set((await busProvider().getSeats(b.tripId)).filter((s) => s.ladiesOnly).map((s) => s.number));
  const people = input.map((p, i) => {
    const r = PassengerSchema({ lead: i === 0, ...trip.requires, ladiesSeat: ladies.has(b.seats[i]) }).safeParse(p);
    if (!r.success) throw new AppError("INVALID_PASSENGERS", `Passenger ${i + 1}: ${r.error.issues[0].message}`, 422, { index: i, field: String(r.error.issues[0].path[0]) });
    return r.data;
  });
  await db.$transaction(async (tx) => {
    let s = b.status;
    if (s === "PAYMENT_PENDING") {
      await tx.payment.updateMany({ where: { bookingId, status: "CREATED" }, data: { status: "FAILED", failureReason: "Replaced: booking was edited" } });
      await mustMove(tx, bookingId, s, "PASSENGER_DETAILS_COMPLETED"); s = "PASSENGER_DETAILS_COMPLETED";
    }
    await tx.passenger.deleteMany({ where: { bookingId } });
    await tx.passenger.createMany({
      data: people.map((p, i) => ({
        bookingId, position: i, seatNumber: b.seats[i], nameEnc: encrypt(p.name), age: p.age, gender: p.gender ?? null, phoneEnc: encryptOpt(p.phone), emailEnc: encryptOpt(p.email),
        idProofEnc: encryptOpt(p.idProof), emergencyEnc: encryptOpt(p.emergencyContact), assistanceEnc: p.assistance?.length ? encrypt(JSON.stringify(p.assistance)) : null,
      })),
    });
    if (s === "SEAT_LOCKED") await mustMove(tx, bookingId, s, "PASSENGER_DETAILS_COMPLETED");
  });
}

async function expire(b: Booking): Promise<boolean> {
  if (!["SEAT_LOCKED", "PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING"].includes(b.status)) return false;
  const done = await db.$transaction(async (tx) => {
    if (!(await move(tx, b.id, b.status, "EXPIRED", {}, "Seat hold ended"))) return false;
    await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "ACTIVE" }, data: { status: "EXPIRED" } });
    return true;
  });
  if (done) await busProvider().releaseSeats({ reference: b.reference, tripId: b.tripId }).catch(() => undefined);
  return done;
}

/** Creates the gateway order, or returns the open one, so a double tap cannot create two. */
export async function createPaymentOrder(bookingId: string, userId: string) {
  const first = await owned(bookingId, userId);
  if (first.lockExpiresAt && first.lockExpiresAt < new Date() && (await expire(first))) throw new AppError("BOOKING_EXPIRED", "The seat hold ended before payment. Nothing was charged. Choose seats again.", 409);
  const gateway = paymentGateway();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${bookingId} FOR UPDATE`;
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    if (b.status !== "PASSENGER_DETAILS_COMPLETED" && b.status !== "PAYMENT_PENDING") throw new AppError("NOT_READY", "Finish the passenger details before paying.", 409);
    if (!b.boardingPoint || !b.droppingPoint) throw new AppError("NOT_READY", "Choose boarding and dropping points before paying.", 409);
    const open = await tx.payment.findFirst({ where: { bookingId, status: "CREATED", amountPaise: b.totalPaise, gateway: gateway.name } });
    const orderId = open?.orderId ?? (await gateway.createOrder({ amountPaise: b.totalPaise, receipt: b.reference })).orderId;
    if (!open) await tx.payment.create({ data: { bookingId, gateway: gateway.name, orderId, amountPaise: b.totalPaise } });
    if (b.status === "PASSENGER_DETAILS_COMPLETED") await mustMove(tx, bookingId, b.status, "PAYMENT_PENDING");
    return { orderId, amountPaise: b.totalPaise, currency: "INR", gateway: gateway.name, isDemo: gateway.isDemo, reference: b.reference };
  }, { timeout: 20_000 });
}

export async function verifyPayment(a: { bookingId: string; userId: string; orderId: string; paymentId: string; signature: string }) {
  await owned(a.bookingId, a.userId);
  const p = await db.payment.findUnique({ where: { orderId: a.orderId } });
  if (!p || p.bookingId !== a.bookingId) throw new AppError("PAYMENT_MISMATCH", "That payment does not belong to this booking.", 400);
  if (!paymentGateway().verifySignature(a)) {
    log.warn("payment.bad_signature", { bookingId: a.bookingId });
    throw new AppError("PAYMENT_UNVERIFIED", "The payment could not be verified. If money left your account, it will be returned automatically.", 400);
  }
  await settlePayment(a.orderId, a.paymentId);
}

/** Runs once per payment no matter how many times the browser, webhook and cron job call it. */
export async function settlePayment(orderId: string, paymentId: string): Promise<void> {
  const p = await db.payment.findUnique({ where: { orderId }, include: { booking: true } });
  if (!p) { log.warn("payment.unknown_order", { orderId }); return; }
  if (p.status !== "CREATED" && p.status !== "FAILED") return;

  const g = await paymentGateway().getPayment(paymentId, orderId, p.amountPaise);
  if (!g || g.orderId !== orderId || g.amountPaise !== p.amountPaise || g.currency !== p.currency) throw new AppError("PAYMENT_MISMATCH", "The payment does not match this booking.", 400);
  if (!g.captured) throw new AppError("PAYMENT_PENDING", "The bank has not completed this payment yet. We will confirm as soon as it does.", 409);

  type Outcome = "already" | "confirm" | "refund" | "duplicate";
  const outcome = await db.$transaction(async (tx): Promise<Outcome> => {
    await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE "id" = ${p.bookingId} FOR UPDATE`;
    const won = await tx.payment.updateMany({ where: { id: p.id, status: { in: ["CREATED", "FAILED"] } }, data: { status: "VERIFIED", gatewayPaymentId: paymentId, method: g.method, failureReason: null } });
    if (!won.count) return "already";
    const b = await tx.booking.findUniqueOrThrow({ where: { id: p.bookingId } });
    if (!["PAYMENT_PENDING", "EXPIRED", "FAILED"].includes(b.status) || b.totalPaise !== p.amountPaise) return "duplicate";
    if (!(await claimSeats(tx, b))) {
      if (b.status === "PAYMENT_PENDING") await mustMove(tx, b.id, b.status, "EXPIRED", {}, "Seats were taken before payment arrived");
      return "refund";
    }
    await mustMove(tx, b.id, b.status, "PAYMENT_VERIFIED", { failureReason: null });
    return "confirm";
  });
  if (outcome === "confirm") await confirmWithProvider(p.bookingId);
  if (outcome === "refund") await startRefund(p.bookingId, "Payment arrived after the seats were released");
  if (outcome === "duplicate") await refundPayment(p, p.amountPaise, "Duplicate or outdated payment");
}

/** Turns this booking's holds into sold seats, retaking them if the hold lapsed but nobody else has them. */
async function claimSeats(tx: Tx, b: Booking): Promise<boolean> {
  const mine = await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "ACTIVE" }, data: { status: "CONSUMED" } });
  if (mine.count === b.seats.length) return true;
  await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "CONSUMED" }, data: { status: "RELEASED" } });
  await tx.seatLock.updateMany({ where: { tripId: b.tripId, seatNumber: { in: b.seats }, status: "ACTIVE", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  const r = await tx.seatLock.createMany({ data: b.seats.map((seatNumber) => ({ tripId: b.tripId, seatNumber, bookingId: b.id, status: "CONSUMED" as const, expiresAt: b.departsAt })), skipDuplicates: true });
  if (r.count === b.seats.length) return true;
  await tx.seatLock.updateMany({ where: { bookingId: b.id, status: "CONSUMED" }, data: { status: "RELEASED" } });
  return false;
}

export async function confirmWithProvider(bookingId: string): Promise<void> {
  if (!(await db.$transaction((tx) => move(tx, bookingId, "PAYMENT_VERIFIED", "PROVIDER_CONFIRMATION_PENDING")))) return;
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { passengers: { orderBy: { position: "asc" } } } });
  try {
    const r = await busProvider().confirm({
      reference: b.reference, tripId: b.tripId, amountPaise: b.farePaise,
      boardingPointId: (b.boardingPoint as { id: string }).id, droppingPointId: (b.droppingPoint as { id: string }).id,
      passengers: b.passengers.map((p) => ({
        seat: p.seatNumber, name: decrypt(p.nameEnc), age: p.age, gender: p.gender ?? undefined, phone: decryptOpt(p.phoneEnc) ?? undefined, email: decryptOpt(p.emailEnc) ?? undefined,
        idProof: decryptOpt(p.idProofEnc) ?? undefined, assistance: JSON.parse(decryptOpt(p.assistanceEnc) ?? "[]"),
      })),
    });
    await db.$transaction(async (tx) => {
      await mustMove(tx, bookingId, "PROVIDER_CONFIRMATION_PENDING", "CONFIRMED", { providerRef: r.providerRef, pnr: r.pnr });
      // The operator has the ID details now; we have no reason to keep them.
      await tx.passenger.updateMany({ where: { bookingId }, data: { idProofEnc: null } });
    });
  } catch (e) {
    log.error("provider.confirm_failed", { bookingId, error: e });
    const rejected = e instanceof AppError && e.status < 500;
    await db.$transaction((tx) => move(tx, bookingId, "PROVIDER_CONFIRMATION_PENDING", "RECONCILIATION_REQUIRED",
      { failureReason: rejected ? e.message : "The bus operator did not respond" }, rejected ? "Provider rejected booking" : "Provider outcome unknown"));
    // A clear "no" can be refunded now. A timeout cannot: the seat may in fact be booked.
    if (rejected) await reconcile(bookingId);
  }
}

/** Asks the provider what really happened, then either confirms the booking or returns the money. */
export async function reconcile(bookingId: string): Promise<BookingStatus> {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId } });
  if (b.status !== "RECONCILIATION_REQUIRED") return b.status;
  const r = await busProvider().getBooking(b.reference);
  if (r.state === "CONFIRMED") {
    await db.$transaction((tx) => move(tx, b.id, "RECONCILIATION_REQUIRED", "CONFIRMED", { providerRef: r.providerRef, pnr: r.pnr, failureReason: null }, "Found confirmed at provider"));
  } else if (r.state === "NOT_FOUND") {
    await db.seatLock.updateMany({ where: { bookingId: b.id, status: "CONSUMED" }, data: { status: "RELEASED" } });
    await startRefund(b.id, "The bus operator could not confirm this booking");
  }
  return (await db.booking.findUniqueOrThrow({ where: { id: bookingId } })).status;
}

async function startRefund(bookingId: string, reason: string, amountPaise?: number) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { payments: { where: { status: "VERIFIED" } } } });
  const p = b.payments[0];
  if (!p) throw new Error(`Refund requested for ${b.reference} but no verified payment exists`);
  if (await db.$transaction((tx) => move(tx, bookingId, b.status, "REFUND_PENDING", { failureReason: reason }, reason))) await refundPayment(p, amountPaise ?? p.amountPaise, reason);
}

async function refundPayment(p: Payment, amountPaise: number, reason: string) {
  const key = `rf_${p.id}`;
  await db.$transaction([
    db.refund.upsert({ where: { idempotencyKey: key }, create: { bookingId: p.bookingId, paymentId: p.id, idempotencyKey: key, amountPaise, reason }, update: {} }),
    db.payment.updateMany({ where: { id: p.id, status: "VERIFIED" }, data: { status: "REFUND_PENDING" } }),
  ]);
  await pushRefund(key).catch((e) => log.error("refund.will_retry", { paymentId: p.id, error: e }));
}

/** Sends or re-checks one refund. Safe to repeat. */
export async function pushRefund(idempotencyKey: string) {
  const r = await db.refund.findUniqueOrThrow({ where: { idempotencyKey }, include: { payment: true } });
  if (r.status === "PROCESSED") return;
  const g = paymentGateway();
  const out = r.gatewayRefundId && r.status === "PENDING" ? await g.getRefund(r.payment.gatewayPaymentId!, r.gatewayRefundId)
    : await g.refund({ paymentId: r.payment.gatewayPaymentId!, amountPaise: r.amountPaise, key: idempotencyKey });
  await applyRefund(idempotencyKey, out.id, out.status);
}
export async function applyRefund(idempotencyKey: string, gatewayRefundId: string, status: "PENDING" | "PROCESSED" | "FAILED") {
  await db.$transaction(async (tx) => {
    const r = await tx.refund.update({ where: { idempotencyKey }, data: { gatewayRefundId, status } });
    if (status !== "PROCESSED") return;
    await tx.payment.update({ where: { id: r.paymentId }, data: { status: "REFUNDED" } });
    await move(tx, r.bookingId, "REFUND_PENDING", "REFUNDED");
  });
}

export function refundQuote(b: Pick<Booking, "farePaise" | "feePaise" | "totalPaise" | "departsAt" | "trip">, now = Date.now()) {
  const hours = (b.departsAt.getTime() - now) / 36e5;
  const tiers = [...(b.trip as unknown as { cancellation: CancellationTier[] }).cancellation].sort((x, y) => y.hoursBefore - x.hoursBefore);
  const refundPercent = hours <= 0 ? 0 : (tiers.find((t) => hours > t.hoursBefore)?.refundPercent ?? 0);
  const refundPaise = Math.floor((b.farePaise * refundPercent) / 100);
  return { refundPercent, refundPaise, chargePaise: b.totalPaise - refundPaise, feePaise: b.feePaise, departed: hours <= 0 };
}
export async function quoteCancellation(bookingId: string, userId: string) {
  const b = await owned(bookingId, userId);
  if (b.status !== "CONFIRMED") throw new AppError("NOT_CANCELLABLE", "Only confirmed bookings can be cancelled.", 409);
  return refundQuote(b);
}

/** The passenger must have seen this exact refund amount; if the tier changed since, they are asked again. */
export async function cancelBooking(bookingId: string, userId: string, acceptedRefundPaise: number, reason?: string) {
  const b = await owned(bookingId, userId);
  if (b.status !== "CONFIRMED") throw new AppError("NOT_CANCELLABLE", "Only confirmed bookings can be cancelled.", 409);
  const q = refundQuote(b);
  if (q.departed) throw new AppError("DEPARTED", "This bus has already left, so the booking cannot be cancelled.", 409);
  if (q.refundPaise !== acceptedRefundPaise) throw new AppError("QUOTE_CHANGED", "The refund amount has changed. Review it and confirm again.", 409, q);
  try {
    // The unique bookingId makes this row the claim: a second request stops here.
    await db.cancellation.create({ data: { bookingId, chargePaise: q.chargePaise, refundPaise: q.refundPaise, reason } });
  } catch (e) {
    if (isUnique(e)) throw new AppError("ALREADY_CANCELLING", "This booking is already being cancelled.", 409);
    throw e;
  }
  try {
    await busProvider().cancel({ reference: b.reference, providerRef: b.providerRef! });
  } catch (e) {
    await db.cancellation.delete({ where: { bookingId } });
    log.error("provider.cancel_failed", { bookingId, error: e });
    throw new AppError("CANCEL_FAILED", "The bus operator did not accept the cancellation. Your ticket is still valid. Try again in a few minutes.", 502);
  }
  await db.$transaction(async (tx) => {
    await mustMove(tx, bookingId, "CONFIRMED", "CANCELLED", {}, reason ?? "Cancelled by passenger");
    await tx.seatLock.updateMany({ where: { bookingId, status: "CONSUMED" }, data: { status: "RELEASED" } });
  });
  if (q.refundPaise > 0) await startRefund(bookingId, "Cancelled by passenger", q.refundPaise);
}

export async function recordPaymentFailure(orderId: string, reason: string) {
  // The booking stays payable while the seats are held, so the passenger can try again.
  await db.payment.updateMany({ where: { orderId, status: "CREATED" }, data: { status: "FAILED", failureReason: reason.slice(0, 200) } });
}

/** Periodic housekeeping: every step is safe to run twice or in parallel. */
export async function maintenance() {
  const now = new Date();
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);
  const s = await getSettings();
  const out = { recovered: 0, expired: 0, reconciled: 0, refunds: 0, purgedMessages: 0, purgedPassengers: 0 };
  const attempt = async (what: string, f: () => Promise<unknown>) => { try { await f(); return 1; } catch (e) { log.error("maintenance.step_failed", { what, error: e }); return 0; } };

  // Paid, but the browser closed and no webhook came.
  let found = 0;
  for (const p of await db.payment.findMany({ where: { status: "CREATED", createdAt: { lt: ago(3), gt: ago(24 * 60) } }, take: 50 }))
    await attempt("recover", async () => { const id = await paymentGateway().findCaptured(p.orderId); if (id) { await settlePayment(p.orderId, id); found++; } });
  out.recovered = found;
  for (const b of await db.booking.findMany({ where: { status: { in: ["SEAT_LOCKED", "PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING"] }, lockExpiresAt: { lt: now } }, take: 200 }))
    out.expired += await attempt("expire", () => expire(b));
  // A server that stopped mid-confirmation leaves bookings here.
  for (const b of await db.booking.findMany({ where: { status: { in: ["PAYMENT_VERIFIED", "PROVIDER_CONFIRMATION_PENDING", "RECONCILIATION_REQUIRED"] }, updatedAt: { lt: ago(2) } }, take: 50 }))
    out.reconciled += await attempt("reconcile", async () => {
      if (b.status === "PAYMENT_VERIFIED") return confirmWithProvider(b.id);
      if (b.status === "PROVIDER_CONFIRMATION_PENDING") await db.$transaction((tx) => move(tx, b.id, b.status, "RECONCILIATION_REQUIRED", {}, "Confirmation was interrupted"));
      await reconcile(b.id);
    });
  for (const r of await db.refund.findMany({ where: { status: { in: ["PENDING", "FAILED"] }, updatedAt: { lt: ago(2) } }, take: 50 })) out.refunds += await attempt("refund", () => pushRefund(r.idempotencyKey));

  out.purgedMessages = (await db.conversationMessage.deleteMany({ where: { createdAt: { lt: ago(s.conversationRetentionDays * 1440) } } })).count;
  await db.conversation.deleteMany({ where: { updatedAt: { lt: ago(s.conversationRetentionDays * 1440) } } });
  const erased = encrypt("Removed");
  out.purgedPassengers = (await db.passenger.updateMany({
    where: { booking: { departsAt: { lt: ago(s.passengerRetentionDays * 1440) } }, NOT: { phoneEnc: null } },
    data: { nameEnc: erased, phoneEnc: null, emailEnc: null, idProofEnc: null, emergencyEnc: null, assistanceEnc: null },
  })).count;
  await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.rateLimit.deleteMany({ where: { resetsAt: { lt: ago(5) } } });
  return out;
}
