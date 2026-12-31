"use client";
import { useState } from "react";
import { StepGate } from "@/components/booking/StepGate";
import { useJourney } from "@/components/providers/journey";
import { Button, Heading } from "@/components/ui";
import { formatTime } from "@/domain/format";
import type { StopPoint } from "@/domain/types";
import type { Journey } from "@/server/conversation";

export default function Page() { return <StepGate steps={["BOARDING", "DROPPING", "CONFIRM_POINTS"]} back={{ label: "Change stops", target: "points" }}>{(j) => <Points j={j} key={`${j.context.boardingPoint}/${j.context.droppingPoint}`} />}</StepGate>; }
function Points({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context, t = j.view.trip!;
  // Choices show at once and are sent together. Stops chosen by voice arrive through the journey.
  const [on, setOn] = useState(c.boardingPoint), [off, setOff] = useState(c.droppingPoint), [warn, setWarn] = useState(false);
  const missing = !on || !off;
  return (
    <>
      <Heading sub={`Times are for your bus with ${t.operator.name}.`}>Where will you get on and off?</Heading>
      <div className="grid gap-8 md:grid-cols-2">
        <Stops legend="Boarding point" list={t.boardingPoints} value={on} onPick={setOn} />
        <Stops legend="Dropping point" list={t.droppingPoints} value={off} onPick={setOff} />
      </div>
      {warn && missing && <p role="alert" className="mt-5 font-medium text-bad-ink">{!on ? "Choose a boarding point." : "Choose a dropping point."}</p>}
      <Button big className="mt-7" busy={busy} onClick={() => (missing ? setWarn(true) : void act({ type: "setPoints", boarding: on!, dropping: off!, confirm: true }))}>Confirm stops</Button>
    </>
  );
}
function Stops({ legend, list, value, onPick }: { legend: string; list: StopPoint[]; value: string | null; onPick(id: string): void }) {
  return (
    <fieldset>
      <legend className="mb-3 text-[1.3rem] font-bold">{legend}</legend>
      <div className="relative grid gap-3">
        {list.map((p, i) => (
          <label key={p.id} className="card flex cursor-pointer items-start gap-4 border-2 p-4 has-checked:border-accent-ink has-checked:bg-tint has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
            <input type="radio" name={legend} checked={value === p.id} onChange={() => onPick(p.id)} className="mt-1.5 size-5 shrink-0 accent-accent" />
            <span className="min-w-0 flex-1"><span className="font-semibold">{i + 1}. {p.name}</span><span className="block text-soft">{p.landmark}</span>{p.stepFree && <span className="font-medium text-accent-ink">Step-free access</span>}</span>
            <span className="font-bold whitespace-nowrap">{formatTime(p.time)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
