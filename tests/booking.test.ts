import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { mockBusProvider } from "@/server/bus/mock";
import { setBusProvider } from "@/server/bus";
import { demoGateway, setPaymentGateway, signDemoPayment } from "@/server/payments";
import * as svc from "@/server/booking/service";
import { loadBooking } from "@/server/booking/view";
import { sendTicket } from "@/server/notifications";
import { ticketPdf } from "@/server/ticket";
import { freeSeats, newUser, pay, person, ready, status, trip } from "./helpers";

beforeAll(async () => { await db.booking.deleteMany(); });
afterEach(() => { setBusProvider(null); setPaymentGateway(null); });

describe("seat locking", () => {
  it("gives a contested seat to exactly one passenger", async () => {
    const t = await trip();
    const [seat] = await freeSeats(t.id, 1);
    const people = await Promise.all(Array.from({ length: 8 }, async () => {
      const u = await newUser();
      return { u, ...(await svc.selectTrip({ userId: u.id, conversationId: null, tripId: t.id, language: "en" })) };
    }));
    const r = await Promise.allSettled(people.map((p) => svc.lockSeats(p.bookingId, p.u.id, [seat])));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    for (const x of r) if (x.status === "rejected") expect((x.reason as AppError).code).toBe("SEAT_TAKEN");
    expect((await mockBusProvider.getSeats(t.id)).find((s) => s.number === seat)!.state).toBe("locked");
  });

  it("frees a lapsed hold for the next passenger and expires the first booking", async () => {
    const a = await ready();
    await db.seatLock.updateMany({ where: { bookingId: a.bookingId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await db.booking.update({ where: { id: a.bookingId }, data: { lockExpiresAt: new Date(Date.now() - 1000) } });
    const u = await newUser();
    const b = await svc.selectTrip({ userId: u.id, conversationId: null, tripId: a.t.id, language: "en" });
    await svc.lockSeats(b.bookingId, u.id, a.seats);
    await expect(svc.createPaymentOrder(a.bookingId, a.user.id)).rejects.toMatchObject({ code: "BOOKING_EXPIRED" });
    expect(await status(a.bookingId)).toBe("EXPIRED");
  });

  it("releases the old seat when the passenger changes seats", async () => {
    const a = await ready();
    const [, next] = await freeSeats(a.t.id, 2);
    await svc.lockSeats(a.bookingId, a.user.id, [next]);
    const map = await mockBusProvider.getSeats(a.t.id);
    expect(map.find((s) => s.number === a.seats[0])!.state).toBe("available");
    expect(await status(a.bookingId)).toBe("SEAT_LOCKED");
  });

  it("lets passengers extend the hold, but not without limit", async () => {
    const a = await ready();
    await db.booking.update({ where: { id: a.bookingId }, data: { lockExpiresAt: new Date(Date.now() + 60_000) } });
    const { expiresAt } = await svc.extendHold(a.bookingId, a.user.id);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 10 * 60_000);
    await db.seatLock.updateMany({ where: { bookingId: a.bookingId }, data: { createdAt: new Date(Date.now() - 44 * 60_000) } });
    await expect(svc.extendHold(a.bookingId, a.user.id)).rejects.toMatchObject({ code: "HOLD_LIMIT" });
  });
});

describe("passenger details", () => {
  it.each([
    [{ name: "" }, "name"], [{ age: 0 }, "age"], [{ age: 130 }, "age"], [{ phone: "12345" }, "phone"], [{ email: "nope" }, "email"], [{ gender: undefined }, "gender"],
  ])("rejects %o", async (bad, field) => {
    const u = await newUser(); const t = await trip();
    const { bookingId } = await svc.selectTrip({ userId: u.id, conversationId: null, tripId: t.id, language: "en" });
    await svc.lockSeats(bookingId, u.id, await freeSeats(t.id, 1));
    await expect(svc.setPassengers(bookingId, u.id, [person(bad)])).rejects.toMatchObject({ code: "INVALID_PASSENGERS", details: { field } });
  });

  it("accepts names in Indian scripts and stores contact details encrypted", async () => {
    const a = await ready();
    await svc.setPassengers(a.bookingId, a.user.id, [person({ name: "ஆஷா ராமன்", phone: "+91 98765 43210" })]);
    const raw = await db.passenger.findFirstOrThrow({ where: { bookingId: a.bookingId } });
    expect(JSON.stringify(raw)).not.toMatch(/ஆஷா|9876543210/);
    expect((await loadBooking(a.bookingId)).passengers[0]).toMatchObject({ name: "ஆஷா ராமன்", phone: "9876543210" });
  });

  it("keeps ladies-only seats for women", async () => {
    const u = await newUser(); const t = await trip();
    const seat = (await mockBusProvider.getSeats(t.id)).find((s) => s.ladiesOnly && s.state === "available");
    if (!seat) return expect((await mockBusProvider.getSeats(t.id)).some((s) => s.ladiesOnly)).toBe(true);
    const { bookingId } = await svc.selectTrip({ userId: u.id, conversationId: null, tripId: t.id, language: "en" });
    await svc.lockSeats(bookingId, u.id, [seat.number]);
    await expect(svc.setPassengers(bookingId, u.id, [person({ gender: "male" })])).rejects.toMatchObject({ code: "INVALID_PASSENGERS" });
  });

  it("does not show one passenger's booking to another", async () => {
    const a = await ready(); const other = await newUser();
    await expect(loadBooking(a.bookingId, other.id)).rejects.toMatchObject({ status: 404 });
    await expect(svc.createPaymentOrder(a.bookingId, other.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("payment", () => {
  it("confirms only after a valid signature and provider confirmation", async () => {
    const a = await ready({ seats: 2 });
    const o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    await expect(svc.verifyPayment({ bookingId: a.bookingId, userId: a.user.id, orderId: o.orderId, paymentId: "pay_fake", signature: "0".repeat(64) })).rejects.toMatchObject({ code: "PAYMENT_UNVERIFIED" });
    expect(await status(a.bookingId)).toBe("PAYMENT_PENDING");
    await svc.verifyPayment({ bookingId: a.bookingId, userId: a.user.id, ...signDemoPayment(o.orderId) });
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    const path = (await db.bookingEvent.findMany({ where: { bookingId: a.bookingId }, orderBy: { createdAt: "asc" } })).map((e) => e.to);
    expect(path).toEqual(["BUS_SELECTED", "SEAT_LOCKED", "PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING", "PAYMENT_VERIFIED", "PROVIDER_CONFIRMATION_PENDING", "CONFIRMED"]);
  });

  it("reuses the open order when Pay is pressed twice", async () => {
    const a = await ready();
    const [x, y] = await Promise.all([svc.createPaymentOrder(a.bookingId, a.user.id), svc.createPaymentOrder(a.bookingId, a.user.id)]);
    expect(x.orderId).toBe(y.orderId);
  });

  it("settles once when browser and webhook report the same payment together", async () => {
    let confirms = 0;
    setBusProvider({ ...mockBusProvider, confirm: async (r) => { confirms++; return mockBusProvider.confirm(r); } });
    const a = await ready();
    const o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    const { paymentId } = signDemoPayment(o.orderId);
    await Promise.all(Array.from({ length: 5 }, () => svc.settlePayment(o.orderId, paymentId)));
    expect(confirms).toBe(1);
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    expect(await db.refund.count({ where: { bookingId: a.bookingId } })).toBe(0);
  });

  it("rejects a payment for the wrong amount", async () => {
    setPaymentGateway({ ...demoGateway, getPayment: async (id, orderId) => ({ id, orderId, amountPaise: 100, currency: "INR", captured: true, method: "upi" }) });
    const a = await ready();
    const o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    await expect(svc.settlePayment(o.orderId, "pay_x1")).rejects.toMatchObject({ code: "PAYMENT_MISMATCH" });
    expect(await status(a.bookingId)).toBe("PAYMENT_PENDING");
  });

  it("allows a retry after a failed payment", async () => {
    const a = await ready();
    const o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    await svc.recordPaymentFailure(o.orderId, "Bank declined");
    const signed = await pay(a.bookingId, a.user.id);
    expect(signed.orderId).not.toBe(o.orderId);
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    // The first attempt clears late: that money goes back and the booking stands.
    await svc.settlePayment(o.orderId, "pay_late");
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    expect((await db.payment.findUniqueOrThrow({ where: { orderId: o.orderId } })).status).toBe("REFUNDED");
  });

  it("honours a late payment if the seat is free, and refunds it if not", async () => {
    for (const taken of [false, true]) {
      const a = await ready();
      const o = await svc.createPaymentOrder(a.bookingId, a.user.id);
      const past = new Date(Date.now() - 1000);
      await db.seatLock.updateMany({ where: { bookingId: a.bookingId }, data: { expiresAt: past } });
      await db.booking.update({ where: { id: a.bookingId }, data: { lockExpiresAt: past } });
      await svc.maintenance();
      expect(await status(a.bookingId)).toBe("EXPIRED");
      if (taken) {
        const u = await newUser();
        const b = await svc.selectTrip({ userId: u.id, conversationId: null, tripId: a.t.id, language: "en" });
        await svc.lockSeats(b.bookingId, u.id, a.seats);
      }
      await svc.settlePayment(o.orderId, `pay_after_${taken}`);
      expect(await status(a.bookingId)).toBe(taken ? "REFUNDED" : "CONFIRMED");
    }
  });
});

describe("provider failures after payment", () => {
  it("refunds in full when the operator rejects the booking", async () => {
    setBusProvider({ ...mockBusProvider, confirm: async () => { throw new AppError("PROVIDER_REJECTED", "Seat closed by operator", 422); } });
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    expect(await status(a.bookingId)).toBe("REFUNDED");
    const b = await loadBooking(a.bookingId);
    expect(b.refunds[0].amountPaise).toBe(b.totalPaise);
    await expect(sendTicket(a.bookingId, "SMS")).rejects.toMatchObject({ code: "NOT_CONFIRMED" });
    expect((await mockBusProvider.getSeats(a.t.id)).find((s) => s.number === a.seats[0])!.state).toBe("available");
  });

  it("never refunds on a timeout until the operator's record is checked", async () => {
    let state: "PENDING" | "CONFIRMED" = "PENDING";
    setBusProvider({
      ...mockBusProvider, confirm: async () => { throw new Error("timeout"); },
      getBooking: async () => (state === "CONFIRMED" ? { state, providerRef: "REAL1", pnr: "PNR1" } : { state }),
    });
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    expect(await svc.reconcile(a.bookingId)).toBe("RECONCILIATION_REQUIRED");
    expect(await db.refund.count({ where: { bookingId: a.bookingId } })).toBe(0);
    state = "CONFIRMED";
    expect(await svc.reconcile(a.bookingId)).toBe("CONFIRMED");
    expect((await loadBooking(a.bookingId)).pnr).toBe("PNR1");
  });

  it("keeps a refund queued when the gateway is down, then sends it once", async () => {
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    setPaymentGateway({ ...demoGateway, refund: async () => { throw new Error("gateway down"); } });
    const q = await svc.quoteCancellation(a.bookingId, a.user.id);
    await svc.cancelBooking(a.bookingId, a.user.id, q.refundPaise);
    expect(await status(a.bookingId)).toBe("REFUND_PENDING");
    setPaymentGateway(null);
    await db.$executeRaw`UPDATE "Refund" SET "updatedAt" = now() - interval '5 minutes' WHERE "bookingId" = ${a.bookingId}`;
    await svc.maintenance();
    expect(await status(a.bookingId)).toBe("REFUNDED");
    expect(await db.refund.count({ where: { bookingId: a.bookingId } })).toBe(1);
  });
});

describe("cancellation", () => {
  it("applies the operator's tiers", () => {
    const now = Date.parse("2026-01-10T00:00:00Z");
    const b = (h: number) => ({ farePaise: 100000, feePaise: 2000, totalPaise: 102000, departsAt: new Date(now + h * 36e5), trip: { cancellation: [{ hoursBefore: 24, refundPercent: 90 }, { hoursBefore: 12, refundPercent: 50 }, { hoursBefore: 0, refundPercent: 0 }] } });
    expect(svc.refundQuote(b(48), now)).toMatchObject({ refundPaise: 90000, chargePaise: 12000 });
    expect(svc.refundQuote(b(13), now).refundPaise).toBe(50000);
    expect(svc.refundQuote(b(2), now).refundPaise).toBe(0);
    expect(svc.refundQuote(b(-1), now).departed).toBe(true);
  });
  it("requires the exact amount the passenger was shown, and runs once", async () => {
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    await expect(svc.cancelBooking(a.bookingId, a.user.id, 1)).rejects.toMatchObject({ code: "QUOTE_CHANGED" });
    const q = await svc.quoteCancellation(a.bookingId, a.user.id);
    const r = await Promise.allSettled([svc.cancelBooking(a.bookingId, a.user.id, q.refundPaise), svc.cancelBooking(a.bookingId, a.user.id, q.refundPaise)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await status(a.bookingId)).toBe("REFUNDED");
  });
  it("leaves the ticket valid if the operator refuses", async () => {
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    setBusProvider({ ...mockBusProvider, cancel: async () => { throw new Error("nope"); } });
    const q = await svc.quoteCancellation(a.bookingId, a.user.id);
    await expect(svc.cancelBooking(a.bookingId, a.user.id, q.refundPaise)).rejects.toMatchObject({ code: "CANCEL_FAILED" });
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    expect(await db.cancellation.count({ where: { bookingId: a.bookingId } })).toBe(0);
  });
});

describe("ticket delivery", () => {
  it("reports demo messages as simulated, never sent", async () => {
    const a = await ready();
    await pay(a.bookingId, a.user.id);
    const r = await sendTicket(a.bookingId, "WHATSAPP");
    expect(r.status).toBe("SIMULATED");
    expect(r.preview).toContain("Chennai to Bengaluru");
    expect(r.to).toBe("******3210");
  });
  it("makes a tagged PDF, including names in Indian scripts", async () => {
    const a = await ready();
    await svc.setPassengers(a.bookingId, a.user.id, [person({ name: "ஆஷா ராமன் Rāman" })]);
    await pay(a.bookingId, a.user.id);
    const pdf = await ticketPdf(await loadBooking(a.bookingId));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toMatch(/\/MarkInfo/);
  });
});
