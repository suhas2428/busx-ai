"use client";
import { motion } from "framer-motion";
import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StepGate } from "@/components/booking/StepGate";
import { Facilities, TimeLine } from "@/components/booking/TripBits";
import { useJourney } from "@/components/providers/journey";
import { PREFS, TIMES } from "@/components/search/SearchForm";
import { Button, Check, Choices, Field, Heading, Notice } from "@/components/ui";
import { BUS_TYPE_LABEL, rupees } from "@/domain/format";
import { BUS_TYPES, type TripPreferences } from "@/domain/types";
import type { Journey } from "@/server/conversation";

export default function Page() { return <StepGate steps={["RESULTS"]} back={{ label: "Choose another bus", target: "bus" }}>{(j) => <Results j={j} />}</StepGate>; }

function Results({ j }: { j: Journey }) {
  const { act, busy } = useJourney();
  const trips = j.view.trips ?? [], c = j.context;
  return (
    <>
      <Heading sub={trips.length ? "The numbers match the ones the assistant reads out." : undefined}>{trips.length ? `${trips.length} ${trips.length === 1 ? "bus" : "buses"} found` : "No buses match"}</Heading>
      {trips.some((t) => t.isDemo) && <Notice tone="demo" className="mb-4">Sample buses for this demo. They are not real services.</Notice>}
      <div className="mb-5 grid gap-3">
        <Choices legend="Sort by" value={c.sort} onChange={(by) => void act({ type: "sort", by })} options={[{ value: "departure", label: "Earliest" }, { value: "price", label: "Cheapest" }, { value: "duration", label: "Fastest" }]} />
        <Filters key={JSON.stringify([c.preferences, c.busType, c.departureTimeRange])} j={j} />
      </div>
      {!trips.length && <div className="card p-6"><p>Try a different time, bus type or date. Fewer preferences will also show more buses.</p><div className="mt-4 flex flex-wrap gap-3"><Button busy={busy} onClick={() => void act({ type: "filter", time: "any", busType: "ANY", preferences: {} })}>Show every bus that day</Button><Button look="secondary" busy={busy} onClick={() => void act({ type: "edit", target: "date" })}>Change date</Button></div></div>}
      <ol className="grid gap-4">
        {trips.map((t, i) => (
          <motion.li key={t.id} layout="position" className="card p-5" aria-labelledby={`t${i}`}>
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 gap-3"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-accent-ink font-bold">{i + 1}</span><div><h2 id={`t${i}`}><span className="sr-only">Option {i + 1}: </span>{t.operator.name}</h2><p className="text-soft">{BUS_TYPE_LABEL[t.type]}</p></div></div>
              <p className="ml-auto text-right"><span className="block text-[1.45rem] leading-tight font-bold">{rupees(t.farePaise)}</span><span className="text-[0.9rem] text-soft">per seat</span></p>
            </div>
            <div className="my-4"><TimeLine trip={t} /></div>
            <Facilities trip={t} />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className={`mr-auto font-semibold ${t.seatsAvailable <= 5 ? "text-warn-ink" : "text-ok-ink"}`}>{t.seatsAvailable} seats available</p>
              <Link href={`/book/bus/${encodeURIComponent(t.id)}`} className="link inline-flex min-h-12 items-center px-2" aria-label={`Details for option ${i + 1}, ${t.operator.name}`}>Details</Link>
              <Button aria-disabled={busy} onClick={() => void act({ type: "selectTrip", tripId: t.id }, { said: `Option ${i + 1}` })} aria-label={`Choose option ${i + 1}, ${t.operator.name}`}>Choose</Button>
            </div>
          </motion.li>
        ))}
      </ol>
    </>
  );
}

function Filters({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context;
  const label = c.departureTimeRange?.label;
  const [time, setTime] = useState(label && label !== "exact" ? label : "any"), [type, setType] = useState(c.busType ?? "ANY"), [p, setP] = useState<TripPreferences>(c.preferences);
  const n = Object.values(c.preferences).filter(Boolean).length + (c.busType !== "ANY" ? 1 : 0) + (label !== "any" ? 1 : 0);
  return (
    <details className="card px-4 [&[open]]:pb-4">
      <summary className="flex min-h-12 items-center gap-2 font-semibold"><SlidersHorizontal className="size-5" aria-hidden />Filters{n > 0 && ` (${n} on)`}</summary>
      <div className="grid gap-5 pt-2">
        <Choices legend="Departure time" value={time} onChange={setTime} options={TIMES} />
        <Field label="Bus type">{(x) => <select {...x} value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="ANY">Any bus</option>{BUS_TYPES.map((b) => <option key={b} value={b}>{BUS_TYPE_LABEL[b]}</option>)}</select>}</Field>
        <Field label="Highest fare per seat, in rupees">{(x) => <input {...x} inputMode="numeric" value={p.maxFarePaise ? p.maxFarePaise / 100 : ""} onChange={(e) => { const v = +e.target.value.replace(/\D/g, ""); setP({ ...p, maxFarePaise: v ? v * 100 : undefined }); }} />}</Field>
        <div className="grid gap-2 sm:grid-cols-2">{PREFS.map(([k, l]) => <Check key={k} label={l} checked={Boolean(p[k])} onChange={(v) => setP({ ...p, [k]: v || undefined })} />)}</div>
        <Button busy={busy} onClick={() => void act({ type: "filter", time, busType: type, preferences: p })}>Show matching buses</Button>
      </div>
    </details>
  );
}
