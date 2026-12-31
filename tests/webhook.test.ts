import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashPassword, hmac, verifyPassword } from "@/lib/crypto";
import { mergeGuest } from "@/server/account";
import * as svc from "@/server/booking/service";
import { handleWebhook } from "@/server/payments/webhook";
import { setPaymentGateway } from "@/server/payments";
import { newUser, ready, status } from "./helpers";

beforeAll(async () => { await db.booking.deleteMany(); await db.webhookEvent.deleteMany(); });
afterEach(() => setPaymentGateway(null));
const send = (body: object, id: string | null, secret = "whsec_test") => { const raw = JSON.stringify(body); return handleWebhook(raw, hmac(raw, secret), id); };

describe("payment webhooks", () => {
  it("confirms a booking when the browser never came back, and handles each event once", async () => {
    const a = await ready(), o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    const event = { event: "payment.captured", payload: { payment: { entity: { id: "pay_hook1", order_id: o.orderId } } } };
    expect(await send(event, "evt_1")).toEqual({ ok: true });
    expect(await status(a.bookingId)).toBe("CONFIRMED");
    expect(await send(event, "evt_1")).toEqual({ duplicate: true });
    expect(await db.payment.count({ where: { bookingId: a.bookingId, status: "VERIFIED" } })).toBeLessThanOrEqual(1);
  });
  it("rejects a wrong signature without touching the booking", async () => {
    const a = await ready(), o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    await expect(send({ event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: o.orderId } } } }, "evt_2", "wrong")).rejects.toMatchObject({ code: "BAD_SIGNATURE" });
    expect(await status(a.bookingId)).toBe("PAYMENT_PENDING");
  });
  it("records a failed payment and still allows a retry", async () => {
    const a = await ready(), o = await svc.createPaymentOrder(a.bookingId, a.user.id);
    await send({ event: "payment.failed", payload: { payment: { entity: { id: "pay_f", order_id: o.orderId, error_description: "Bank declined" } } } }, "evt_3");
    expect((await svc.createPaymentOrder(a.bookingId, a.user.id)).orderId).not.toBe(o.orderId);
  });
});

describe("accounts", () => {
  it("stores passwords as salted hashes", async () => {
    const [a, b] = [await hashPassword("correct horse"), await hashPassword("correct horse")];
    expect(a).not.toBe(b);
    expect(a).not.toContain("correct");
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("wrong horse", a)).toBe(false);
  });
  it("moves guest bookings into an account", async () => {
    const a = await ready(), u = await newUser();
    await mergeGuest(a.user.id, u.id);
    expect((await db.booking.findUniqueOrThrow({ where: { id: a.bookingId } })).userId).toBe(u.id);
  });
});
