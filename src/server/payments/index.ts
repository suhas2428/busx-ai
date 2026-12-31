import { env } from "@/lib/env";
import { hmac, safeEqual, token } from "@/lib/crypto";
import { unavailable } from "@/lib/errors";
import { fetchJson, tracked } from "@/lib/health";

export interface GatewayPayment { id: string; orderId: string; amountPaise: number; currency: string; captured: boolean; method: string | null }
export interface GatewayRefund { id: string; status: "PENDING" | "PROCESSED" | "FAILED" }
export interface PaymentGateway {
  readonly name: "razorpay" | "demo";
  readonly isDemo: boolean;
  createOrder(r: { amountPaise: number; receipt: string }): Promise<{ orderId: string }>;
  verifySignature(r: { orderId: string; paymentId: string; signature: string }): boolean;
  /** The gateway's own record. This, not the browser, decides whether money moved. */
  getPayment(paymentId: string, orderId: string, expectedPaise: number): Promise<GatewayPayment | null>;
  /** Finds a captured payment for an order when the browser never reported back. */
  findCaptured(orderId: string): Promise<string | null>;
  refund(r: { paymentId: string; amountPaise: number; key: string }): Promise<GatewayRefund>;
  getRefund(paymentId: string, refundId: string): Promise<GatewayRefund>;
}

const refundStatus = (s: string): GatewayRefund["status"] => (s === "processed" ? "PROCESSED" : s === "failed" ? "FAILED" : "PENDING");

const api = (path: string, body?: unknown) => {
  const e = env();
  return tracked("payments", () => fetchJson(`https://api.razorpay.com/v1${path}`, {
    method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString("base64")}` },
  }));
};
type RzpPayment = { id: string; order_id: string; amount: number; currency: string; status: string; method?: string };
type RzpRefund = { id: string; status: string; receipt?: string | null };

const razorpay: PaymentGateway = {
  name: "razorpay",
  isDemo: false,
  async createOrder({ amountPaise, receipt }) {
    // payment_capture: authorised payments are captured automatically.
    const o = (await api("/orders", { amount: amountPaise, currency: "INR", receipt, payment_capture: 1 })) as { id: string };
    return { orderId: o.id };
  },
  verifySignature: ({ orderId, paymentId, signature }) => safeEqual(hmac(`${orderId}|${paymentId}`, env().RAZORPAY_KEY_SECRET!), signature),
  async getPayment(id) {
    const p = (await api(`/payments/${encodeURIComponent(id)}`)) as RzpPayment;
    return { id: p.id, orderId: p.order_id, amountPaise: p.amount, currency: p.currency, captured: p.status === "captured", method: p.method ?? null };
  },
  async findCaptured(orderId) {
    const r = (await api(`/orders/${encodeURIComponent(orderId)}/payments`)) as { items: RzpPayment[] };
    return r.items.find((p) => p.status === "captured")?.id ?? null;
  },
  async refund({ paymentId, amountPaise, key }) {
    // A retry after a timeout must find the first refund rather than send money twice.
    const prior = (await api(`/payments/${encodeURIComponent(paymentId)}/refunds`)) as { items: RzpRefund[] };
    const r = prior.items.find((x) => x.receipt === key) ?? ((await api(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, receipt: key })) as RzpRefund);
    return { id: r.id, status: refundStatus(r.status) };
  },
  async getRefund(paymentId, refundId) {
    const r = (await api(`/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}`)) as RzpRefund;
    return { id: r.id, status: refundStatus(r.status) };
  },
};

const demoSecret = () => `demo:${env().DATA_ENCRYPTION_KEY}`;
/** Stands in for the gateway's hosted page. Signs exactly as Razorpay does, so verification is the same code. */
export const signDemoPayment = (orderId: string) => {
  const paymentId = `pay_demo_${token(9)}`;
  return { orderId, paymentId, signature: hmac(`${orderId}|${paymentId}`, demoSecret()) };
};
const demo: PaymentGateway = {
  name: "demo",
  isDemo: true,
  async createOrder() { return { orderId: `order_demo_${token(9)}` }; },
  verifySignature: ({ orderId, paymentId, signature }) => safeEqual(hmac(`${orderId}|${paymentId}`, demoSecret()), signature),
  async getPayment(id, orderId, amountPaise) { return { id, orderId, amountPaise, currency: "INR", captured: true, method: "demo" }; },
  async findCaptured() { return null; },
  async refund({ key }) { return { id: `rfnd_demo_${key}`, status: "PROCESSED" }; },
  async getRefund(_p, id) { return { id, status: "PROCESSED" }; },
};

let override: PaymentGateway | null = null;
export const setPaymentGateway = (g: PaymentGateway | null) => { override = g; };
export const demoGateway = demo;

export function paymentGateway(): PaymentGateway {
  if (override) return override;
  const e = env();
  if (e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET) return razorpay;
  if (e.DEMO_MODE) return demo;
  throw unavailable("Payment");
}
export const verifyWebhook = (raw: string, signature: string) => {
  const s = env().RAZORPAY_WEBHOOK_SECRET;
  return Boolean(s) && safeEqual(hmac(raw, s!), signature);
};
