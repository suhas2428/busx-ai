"use client";
import { useEffect, useRef } from "react";
import type { Step } from "@/conversation/context";
import type { Journey } from "@/server/conversation";
import { Button, LinkButton, Loading } from "@/components/ui";
import { useJourney } from "@/components/providers/journey";
import { screenFor } from "@/lib/screens";

/** Loads the journey for a booking screen, and offers the right place to go when this step does not apply. */
export function StepGate({ steps, children, back }: { steps: Step[]; children(j: Journey): React.ReactNode; back?: { label: string; target: "bus" | "points" | "seats" | "details" } }) {
  const { journey, open, notice, act, busy } = useJourney();
  const asked = useRef(false);
  useEffect(() => { if (!journey && !asked.current) { asked.current = true; void open(); } }, [journey, open]);
  if (!journey) return notice ? <div className="card p-6"><p>{notice}</p><Button className="mt-4" onClick={() => void open()}>Try again</Button></div> : <Loading label="Loading your journey" />;
  if (steps.includes(journey.reply.step)) return children(journey);
  const to = screenFor(journey.reply.step, journey.context) ?? "/assistant";
  return (
    <div className="card p-6">
      <h1>{back ? "You have already done this step" : "This step comes later"}</h1>
      <p className="mt-2 text-soft">Your journey is saved where you left it.</p>
      <div className="mt-5 flex flex-wrap gap-3"><LinkButton href={to}>Continue booking</LinkButton>{back && !journey.context.completed && <Button look="secondary" busy={busy} onClick={() => void act({ type: "edit", target: back.target })}>{back.label}</Button>}</div>
    </div>
  );
}
