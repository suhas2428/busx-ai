import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/logger";
import { applyRefund, recordPaymentFailure, settlePayment } from "../booking/service";
import { verifyWebhook } from "./index";

interface Event { event: string; payload: { payment?: { entity: { id: string; order_id: string; error_description?: string } }; refund?: { entity: { id: string; receipt?: string | null } } } }

/** Processes each event once. If processing fails the record is removed, so the gateway's retry is not ignored. */
export async function handleWebhook(raw: string, signature: string, eventId: string | null) {
  if (!verifyWebhook(raw, signature)) throw new AppError("BAD_SIGNATURE", "The webhook signature is not valid.", 400);
  const e = JSON.parse(raw) as Event;
  const id = eventId ?? `${e.event}:${e.payload.payment?.entity.id ?? e.payload.refund?.entity.id}`;
  const first = await db.webhookEvent.createMany({ data: [{ id, type: e.event }], skipDuplicates: true });
  if (!first.count) return { duplicate: true };
  try {
    const pay = e.payload.payment?.entity, refund = e.payload.refund?.entity;
    if (e.event === "payment.captured" && pay) await settlePayment(pay.order_id, pay.id);
    else if (e.event === "payment.failed" && pay) await recordPaymentFailure(pay.order_id, pay.error_description ?? "Payment failed");
    else if ((e.event === "refund.processed" || e.event === "refund.failed") && refund) {
      const r = await db.refund.findFirst({ where: { OR: [{ gatewayRefundId: refund.id }, ...(refund.receipt ? [{ idempotencyKey: refund.receipt }] : [])] } });
      if (r) await applyRefund(r.idempotencyKey, refund.id, e.event === "refund.processed" ? "PROCESSED" : "FAILED");
      else log.warn("webhook.unknown_refund", { refundId: refund.id });
    }
  } catch (err) {
    await db.webhookEvent.delete({ where: { id } }).catch(() => undefined);
    throw err;
  }
  return { ok: true };
}
