"use client";
import { CreditCard, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Price } from "@/components/booking/BookingFacts";
import { HoldTimer } from "@/components/booking/HoldTimer";
import { StepGate } from "@/components/booking/StepGate";
import { useJourney } from "@/components/providers/journey";
import { Button, Heading, LinkButton, Notice } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { rupees } from "@/domain/format";
import { api, messageOf } from "@/lib/api";
import { checkout } from "@/lib/razorpay";
import type { Journey } from "@/server/conversation";

interface Order { orderId: string; amountPaise: number; isDemo: boolean; reference: string; keyId: string | null }
export default function Page() { return <StepGate steps={["PAYMENT"]}>{(j) => <Pay j={j} />}</StepGate>; }

function Pay({ j }: { j: Journey }) {
  const { setPaid, quiet, act, tell, takeApproval, busy: talking } = useJourney(), router = useRouter(), b = j.view.booking!;
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [demo, setDemo] = useState<Order | null>(null);
  const pay = useRef<HTMLButtonElement>(null), panel = useRef<HTMLHeadingElement>(null);
  // Typing "pay now" brings the passenger to this button, and they press it themselves.
  useEffect(() => { if (j.reply.effect === "openCheckout") pay.current?.focus(); }, [j]);
  useEffect(() => { if (demo) panel.current?.focus(); }, [demo]);

  const waiting = ["PAYMENT_VERIFIED", "PROVIDER_CONFIRMATION_PENDING", "RECONCILIATION_REQUIRED"].includes(b.status), open = ["PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING"].includes(b.status);
  // "Pay now", said aloud after hearing the total, is the passenger's own approval. It counts once: a reload or a return to this page never pays.
  useEffect(() => {
    if (j.reply.effect !== "openCheckout" || !takeApproval()) return;
    if (open) void begin(true); else void tell("", j.reply.text);
    // Only a new reply can carry an approval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [j]);
  if (waiting) return <div className="card max-w-xl p-6"><h1>Your payment is received</h1><p className="mt-2 text-soft">We are waiting for the bus operator to confirm.</p><LinkButton className="mt-5" href="/book/processing">See progress</LinkButton></div>;
  if (!open) return <div className="card max-w-xl p-6"><h1>This booking has closed</h1><p className="mt-2 text-soft">{b.refunds.length ? "Your payment is being returned in full." : "Nothing was charged."} You can start a new booking.</p><Button className="mt-5" busy={talking} onClick={() => void act({ type: "command", name: "restart" })}>Start a new booking</Button></div>;

  async function begin(aloud = false) {
    quiet(); setBusy(true); setProblem("");
    try {
      const o = await api<Order>("/api/payments/order", { body: { bookingId: b.id, approved: true } });
      // The spoken "pay now" already approved this amount. No money moves in a demo, so there is nothing more to ask.
      if (o.isDemo && aloud) { await finishDemo(true, o); return; }
      if (o.isDemo) { setDemo(o); setBusy(false); return; }
      const r = await checkout({ keyId: o.keyId!, orderId: o.orderId, amountPaise: o.amountPaise, reference: o.reference, name: b.passengers[0]?.name, phone: b.passengers[0]?.phone, email: b.passengers[0]?.email });
      if (r.state === "paid") { setPaid({ bookingId: b.id, orderId: r.orderId, paymentId: r.paymentId, signature: r.signature }); router.push("/book/processing"); return; }
      if (r.state === "failed") { await api("/api/payments/failure", { body: { orderId: o.orderId, reason: r.reason } }).catch(() => undefined); setProblem(`${r.reason} Your seats are still held, so you can try again.`); void tell("payFailed"); }
      else { setProblem("You closed the payment window. Nothing was charged, and your seats are still held."); void tell("payFailed"); }
    } catch (e) { const why = (e as Error).message === "checkout blocked" ? "The payment window could not load. Check your connection or ad blocker, then try again. Nothing was charged." : messageOf(e); setProblem(why); void tell("", why); }
    setBusy(false);
  }
  async function finishDemo(ok: boolean, order = demo!) {
    setBusy(true);
    try {
      if (ok) { const r = await api<{ orderId: string; paymentId: string; signature: string }>("/api/payments/demo", { body: { orderId: order.orderId } }); setPaid({ bookingId: b.id, ...r }); router.push("/book/processing"); return; }
      await api("/api/payments/failure", { body: { orderId: order.orderId, reason: "Demo: payment declined" } });
      setProblem("The demo payment was declined. Nothing was charged. Your seats are still held, so you can try again.");
      void tell("payFailed");
    } catch (e) { setProblem(messageOf(e)); void tell("", messageOf(e)); }
    setDemo(null); setBusy(false);
  }
  return (
    <div className="max-w-xl">
      <HoldTimer bookingId={b.id} until={b.lockExpiresAt!} />
      <Heading sub={`${cityName(b.sourceId)} to ${cityName(b.destinationId)}, ${b.seats.length === 1 ? "seat" : "seats"} ${b.seats.join(", ")}`}>Pay for your booking</Heading>
      <div className="card p-5"><Price b={b} /></div>
      {problem && <Notice tone="bad" live className="mt-5">{problem}</Notice>}
      {demo ? (
        <section className="card mt-6 border-2 border-dashed border-warn-ink p-5" aria-labelledby="demo-h">
          <h2 id="demo-h" ref={panel} tabIndex={-1}>Demo payment</h2>
          <p className="mt-2 text-soft">Razorpay is not connected on this server, so no money moves. Choose what the bank should answer.</p>
          <div className="mt-4 flex flex-wrap gap-3"><Button busy={busy} onClick={() => void finishDemo(true)}>Approve demo payment</Button><Button look="secondary" disabled={busy} onClick={() => void finishDemo(false)}>Decline demo payment</Button></div>
        </section>
      ) : (
        <>
          <Button ref={pay} big busy={busy} className="mt-6 w-full" onClick={() => void begin()}><CreditCard className="size-6" aria-hidden />Pay {rupees(b.totalPaise)}</Button>
          <p className="mt-4 flex gap-2.5 text-soft"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-ok-ink" aria-hidden />{b.isDemo ? "This is a demo, so nothing is charged." : "You pay on Razorpay's secure page by card, UPI or net banking. BUSX AI never sees those details."}</p>
        </>
      )}
    </div>
  );
}
