/** Razorpay's hosted checkout. Card, UPI and bank details go to Razorpay and never reach our server. */
interface Success { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface Checkout { open(): void; on(e: "payment.failed", f: (r: { error: { description?: string } }) => void): void }
type Ctor = new (o: object) => Checkout;
let loading: Promise<Ctor> | null = null;

function load(): Promise<Ctor> {
  return (loading ??= new Promise<Ctor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve((window as unknown as { Razorpay: Ctor }).Razorpay);
    s.onerror = () => { loading = null; s.remove(); reject(new Error("checkout blocked")); };
    document.head.append(s);
  }));
}
export type CheckoutResult = { state: "paid"; orderId: string; paymentId: string; signature: string } | { state: "failed"; reason: string } | { state: "closed" };

export async function checkout(o: { keyId: string; orderId: string; amountPaise: number; reference: string; name?: string; phone?: string | null; email?: string | null }): Promise<CheckoutResult> {
  const Razorpay = await load();
  return new Promise((resolve) => {
    let failed: string | null = null;
    const c = new Razorpay({
      key: o.keyId, order_id: o.orderId, amount: o.amountPaise, currency: "INR", name: "BUSX AI", description: `Bus booking ${o.reference}`,
      prefill: { name: o.name, contact: o.phone ?? undefined, email: o.email ?? undefined }, theme: { color: "#0B1220" },
      handler: (r: Success) => resolve({ state: "paid", orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      // Razorpay lets the passenger retry inside its own window, so the result is only final when it closes.
      modal: { ondismiss: () => resolve(failed ? { state: "failed", reason: failed } : { state: "closed" }) },
    });
    c.on("payment.failed", (r) => { failed = r.error.description ?? "The payment did not go through."; });
    c.open();
  });
}
