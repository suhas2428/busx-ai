"use client";
import { JourneyFacts, People, Price } from "@/components/booking/BookingFacts";
import { HoldTimer } from "@/components/booking/HoldTimer";
import { StepGate } from "@/components/booking/StepGate";
import { useJourney } from "@/components/providers/journey";
import { Button, Heading } from "@/components/ui";
import { cancellationText } from "@/domain/format";
import type { Journey } from "@/server/conversation";

export default function Page() { return <StepGate steps={["SUMMARY"]}>{(j) => <Summary j={j} />}</StepGate>; }
function Summary({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), b = j.view.booking!;
  const edit = (target: "bus" | "points" | "seats" | "details", what: string) => <button type="button" aria-disabled={busy} onClick={() => void act({ type: "edit", target })} className="link min-h-11" aria-label={`Change ${what}`}>Change</button>;
  return (
    <div className="max-w-3xl">
      <HoldTimer bookingId={b.id} until={b.lockExpiresAt!} />
      <Heading sub="Nothing is charged on this screen.">Check your booking</Heading>
      <div className="card px-5">
        <Part title="Journey" change={edit("bus", "bus")}><JourneyFacts b={b} /><div className="mt-3 flex flex-wrap gap-x-6"><button type="button" aria-disabled={busy} onClick={() => void act({ type: "edit", target: "points" })} className="link min-h-11">Change stops</button><button type="button" aria-disabled={busy} onClick={() => void act({ type: "edit", target: "seats" })} className="link min-h-11">Change seats</button></div></Part>
        <Part title="Passengers" change={edit("details", "passenger details")}><People b={b} /></Part>
        <Part title="If you cancel"><ul className="grid gap-1 text-soft">{cancellationText(b.trip.cancellation).map((t) => <li key={t}>{t}</li>)}</ul></Part>
        <Part title="Price"><Price b={b} /></Part>
      </div>
      <div className="mt-6 flex flex-wrap gap-3"><Button big busy={busy} onClick={() => void act({ type: "answer", yes: true }, { said: "Yes, continue to payment" })}>Continue to payment</Button><Button big look="secondary" aria-disabled={busy} onClick={() => void act({ type: "command", name: "restart" }, { said: "Start over" })}>Start over</Button></div>
    </div>
  );
}
function Part({ title, change, children }: { title: string; change?: React.ReactNode; children: React.ReactNode }) { return <section className="border-t border-line py-5 first:border-0"><div className="mb-2 flex items-center justify-between gap-3"><h2>{title}</h2>{change}</div>{children}</section>; }
