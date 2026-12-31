"use client";
import { Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { Button, Heading, LinkButton, Notice } from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";

const STAGES = ["Payment checked with the payment service", "Seats confirmed by the bus operator", "Ticket ready"];
const DONE_AT: Record<string, number> = { PAYMENT_VERIFIED: 1, PROVIDER_CONFIRMATION_PENDING: 1, RECONCILIATION_REQUIRED: 1, CONFIRMED: 3 };

/** Shows only what the server has verified. The browser's own payment result is never treated as proof. */
export default function Page() {
  const { paid, setPaid, act, tell, journey, open } = useJourney(), router = useRouter();
  const [status, setStatus] = useState(""), [problem, setProblem] = useState(""), [slow, setSlow] = useState(false), [id, setId] = useState<string | null>(null);
  const started = useRef(false);
  const [round, setRound] = useState(0);
  // Said aloud as well, so nobody is left wondering during the wait or after a failure.
  const told = useRef("");
  useEffect(() => {
    const what = problem || (slow ? "slow" : "confirming");
    if (told.current === what) return;
    told.current = what;
    if (problem) void tell("", problem); else if (slow) void tell("", "This is taking longer than usual. I am still checking with the operator. If they cannot confirm your seat, your payment is returned in full.", false); else void tell("confirming", undefined, false);
  }, [problem, slow, tell]);

  useEffect(() => { if (!journey && !paid()) void open(); }, [journey, open, paid]);
  useEffect(() => {
    const bookingId = paid()?.bookingId ?? journey?.context.bookingId;
    if (!bookingId) return;
    let stop = false;
    void (async () => {
      setId(bookingId);
      if (paid() && !started.current) {
        started.current = true;
        // A lost answer is not a failure: the status check below finds out what happened.
        try { await api("/api/payments/verify", { body: paid()! }); } catch (e) { if (e instanceof ApiError && e.status >= 400 && e.status < 500) { if (!stop) setProblem(messageOf(e)); return; } }
      }
      for (let i = 0; i < 40 && !stop; i++) {
        try {
          const r = await api<{ status: string; failureReason: string | null }>(`/api/payments/status/${bookingId}`);
          if (stop) return;
          setStatus(r.status);
          if (r.status === "CONFIRMED") { setPaid(null); await act({ type: "command", name: "refresh" }, { stay: true }); if (!stop) router.replace(`/book/confirmation/${bookingId}`); return; }
          if (["REFUND_PENDING", "REFUNDED"].includes(r.status)) { setProblem(`${r.failureReason ?? "The bus operator could not confirm this booking"}. Your payment is being returned in full.`); return; }
          if (["FAILED", "EXPIRED", "CANCELLED"].includes(r.status)) { setProblem("This booking was not completed. If any money left your account, it is returned automatically."); return; }
        } catch { /* keep checking */ }
        if (i === 8) setSlow(true);
        await new Promise((r) => setTimeout(r, i < 8 ? 900 : 3000));
      }
    })();
    return () => { stop = true; };
    // A new round starts the checks again. Journey updates must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, Boolean(journey)]);

  const at = DONE_AT[status] ?? 0;
  return (
    <div className="max-w-xl">
      <Heading sub="Keep this page open. You will not be charged twice if you reload it.">{problem ? "Your booking was not completed" : "Confirming your booking"}</Heading>
      {problem ? (
        <><Notice tone="bad" live>{problem}</Notice><div className="mt-5 flex flex-wrap gap-3"><Button onClick={() => void act({ type: "command", name: "restart" })}>Start a new booking</Button><LinkButton look="secondary" href="/help">Get help</LinkButton></div></>
      ) : (
        <>
          <ol className="card grid gap-1 p-5" aria-live="polite">
            {STAGES.map((s, i) => <li key={s} className={`flex min-h-12 items-center gap-3 ${i > at ? "text-soft" : "font-semibold"}`}><span aria-hidden className={`grid size-8 place-items-center rounded-full border-2 ${i < at ? "border-ok-ink text-ok-ink" : i === at ? "border-accent-ink text-accent-ink" : "border-line"}`}>{i < at ? <Check className="size-5" strokeWidth={3} /> : i === at ? <LoaderCircle className="size-5 animate-spin" /> : null}</span>{s}<span className="sr-only">{i < at ? ", done" : i === at ? ", in progress" : ", waiting"}</span></li>)}
          </ol>
          {slow && <Notice tone="warn" live className="mt-5">This is taking longer than usual. We keep checking with the operator. If they cannot confirm your seats, your payment is returned in full. You can leave this page and find the booking under My trips.<div className="mt-3 flex flex-wrap gap-3"><Button look="secondary" onClick={async () => { if (id) await api(`/api/bookings/${id}/confirm`, { method: "POST" }).catch(() => undefined); setRound(round + 1); }}>Check again now</Button><LinkButton look="quiet" href="/bookings">My trips</LinkButton></div></Notice>}
        </>
      )}
    </div>
  );
}
