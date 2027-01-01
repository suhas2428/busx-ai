"use client";
import { motion } from "framer-motion";
import { SlidersHorizontal, Star } from "lucide-react";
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
      <Heading>{trips.length ? `${trips.length} ${trips.length === 1 ? "bus" : "buses"} found` : "No buses match"}</Heading>
      {trips.some((t) => t.isDemo) && <Notice tone="demo" className="mb-4">Sample buses for this demo. They are not real services.</Notice>}
      <div className="mb-5 grid gap-3">
        <Quick j={j} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="radiogroup" aria-label="Sort by" className="flex flex-1 rounded-xl border border-line bg-panel p-1 sm:max-w-md">
            {SORTS.map(([by, label]) => <label key={by} className="relative flex min-h-11 flex-1 items-center justify-center rounded-lg px-2 font-semibold text-soft has-checked:bg-tint has-checked:text-accent-ink has-focus-visible:outline-3 has-focus-visible:outline-accent-ink"><input type="radio" name="sort" className="absolute inset-0 cursor-pointer opacity-0" checked={c.sort === by} onChange={() => void act({ type: "sort", by })} />{label}</label>)}
          </div>
        </div>
        <Filters key={JSON.stringify([c.preferences, c.busType, c.departureTimeRange])} j={j} />
      </div>
      {!trips.length && <div className="card p-6"><p>Try a different time, bus type or date. Fewer preferences will also show more buses.</p><div className="mt-4 flex flex-wrap gap-3"><Button busy={busy} onClick={() => void act({ type: "filter", time: "any", busType: "ANY", preferences: {} })}>Show every bus that day</Button><Button look="secondary" busy={busy} onClick={() => void act({ type: "edit", target: "date" })}>Change date</Button></div></div>}
      <ol className="grid gap-4">
        {trips.map((t, i) => (
          <motion.li key={t.id} layout="position" className="card overflow-hidden" aria-labelledby={`t${i}`}>
            <div className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-5">
              <div className="min-w-0">
                <TimeLine trip={t} />
                <div className="mt-3 flex items-start gap-3">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-raised text-[0.95rem] font-bold">{i + 1}</span>
                  <div className="min-w-0"><h2 id={`t${i}`} className="text-[1.15rem]"><span className="sr-only">Option {i + 1}: </span>{t.operator.name}</h2><p className="text-soft">{BUS_TYPE_LABEL[t.type]}</p></div>
                  {t.rating && <p className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg bg-ok-ink px-2 py-0.5 font-bold text-panel"><Star className="size-3.5 fill-current" aria-hidden /><span className="sr-only">Rated </span>{t.rating}<span className="sr-only"> out of 5</span></p>}
                </div>
              </div>
              <div className="fare flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center sm:border-l sm:border-line sm:pl-6">
                <div className="sm:text-right"><p className="text-[1.6rem] leading-tight font-bold">{rupees(t.farePaise)}</p><p className={`font-semibold ${t.seatsAvailable <= 5 ? "text-warn-ink" : "text-ok-ink"}`}>{t.seatsAvailable} {t.seatsAvailable === 1 ? "seat" : "seats"} left</p></div>
                <Button className="min-w-32" aria-disabled={busy} onClick={() => void act({ type: "selectTrip", tripId: t.id }, { said: `Option ${i + 1}` })} aria-label={`Choose option ${i + 1}, ${t.operator.name}`}>Choose</Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line px-4 py-1.5 sm:px-5">
              <div className="min-w-0 flex-1 py-1.5"><Facilities trip={t} /></div>
              <Link href={`/book/bus/${encodeURIComponent(t.id)}`} className="link inline-flex min-h-12 items-center px-1" aria-label={`Details for option ${i + 1}, ${t.operator.name}`}>Details</Link>
            </div>
          </motion.li>
        ))}
      </ol>
    </>
  );
}

const SORTS = [["departure", "Earliest"], ["price", "Cheapest"], ["duration", "Fastest"]] as const;

/** The filters people reach for most, one press each. Everything else is under "All filters". */
function Quick({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context, label = c.departureTimeRange?.label, type = c.busType ?? "ANY", p = c.preferences;
  const time = !label || label === "exact" ? undefined : label;
  const set = (x: { time?: typeof time; busType?: typeof type; preferences?: TripPreferences }) => { if (!busy) void act({ type: "filter", time, busType: type, preferences: p, ...x }); };
  const chips = [
    ["AC sleeper", type === "AC_SLEEPER", () => set({ busType: type === "AC_SLEEPER" ? "ANY" : "AC_SLEEPER" })], ["AC seater", type === "AC_SEATER", () => set({ busType: type === "AC_SEATER" ? "ANY" : "AC_SEATER" })],
    ["Night", time === "night", () => set({ time: time === "night" ? "any" : "night" })], ["Lower berth", Boolean(p.lower), () => set({ preferences: { ...p, lower: !p.lower || undefined } })],
    ["Charging point", Boolean(p.charging), () => set({ preferences: { ...p, charging: !p.charging || undefined } })], ["Toilet", Boolean(p.toilet), () => set({ preferences: { ...p, toilet: !p.toilet || undefined } })],
  ] as const;
  return <div role="group" aria-label="Quick filters" className="flex flex-wrap gap-2">{chips.map(([l, on, go], i) => <button key={l} type="button" aria-pressed={on} aria-disabled={busy} onClick={go} className={`chip bg-panel ${i > 3 ? "max-sm:hidden" : ""}`}>{l}</button>)}</div>;
}

function Filters({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context;
  const label = c.departureTimeRange?.label;
  const [time, setTime] = useState(label && label !== "exact" ? label : "any"), [type, setType] = useState(c.busType ?? "ANY"), [p, setP] = useState<TripPreferences>(c.preferences);
  const n = Object.values(c.preferences).filter(Boolean).length + (c.busType !== "ANY" ? 1 : 0) + (label !== "any" ? 1 : 0);
  return (
    <details className="card px-4 [&[open]]:pb-4">
      <summary className="flex min-h-12 items-center gap-2 font-semibold"><SlidersHorizontal className="size-5" aria-hidden />All filters{n > 0 && ` (${n} on)`}</summary>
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
