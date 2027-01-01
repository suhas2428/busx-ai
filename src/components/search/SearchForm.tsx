"use client";
import { ArrowUpDown, Minus, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addDays } from "@/conversation/nlu/dates";
import { useJourney } from "@/components/providers/journey";
import { Button, Check, Choices, Field } from "@/components/ui";
import { CITIES, cityName } from "@/domain/cities";
import { BUS_TYPE_LABEL } from "@/domain/format";
import { BUS_TYPES, type TripPreferences } from "@/domain/types";

type Time = "early" | "morning" | "afternoon" | "evening" | "night" | "any";
export const TIMES: { value: Time; label: string; hint: string }[] = [
  { value: "any", label: "Any time", hint: "All day" }, { value: "early", label: "Early", hint: "4 to 7 AM" }, { value: "morning", label: "Morning", hint: "6 AM to 12 PM" },
  { value: "afternoon", label: "Afternoon", hint: "12 to 5 PM" }, { value: "evening", label: "Evening", hint: "5 to 8:30 PM" }, { value: "night", label: "Night", hint: "8 PM to 4 AM" },
];
export const PREFS: [keyof Omit<TripPreferences, "maxFarePaise">, string][] = [["accessible", "Wheelchair access confirmed by the operator"], ["lower", "Lower berth available"], ["toilet", "Toilet"], ["charging", "Charging point"], ["tracking", "Live tracking"]];

export interface Route { source: string; destination: string }
const POPULAR: Route[] = [["chennai", "bengaluru"], ["chennai", "madurai"], ["bengaluru", "hyderabad"], ["coimbatore", "chennai"], ["mumbai", "pune"], ["delhi", "jaipur"]].map(([source, destination]) => ({ source, destination }));

/** What the passenger set here wins. Until then each box shows what the assistant has understood, so speaking fills in the form. */
export function SearchForm({ today, windowDays, usual }: { today: string; windowDays: number; usual: Route[] }) {
  const { journey, act, busy } = useJourney();
  const c = journey && !journey.context.completed ? journey.context : null;
  const heard = { from: c?.source ?? "", to: c?.destination ?? "", date: c?.travelDate ?? "", n: c?.passengerCount ?? 0 };
  const [own, setOwn] = useState<Partial<typeof heard>>({}), [was, setWas] = useState(heard);
  const changed = (Object.keys(heard) as (keyof typeof heard)[]).filter((k) => heard[k] !== was[k]);
  if (changed.length) {
    setWas(heard);
    // A new answer given aloud replaces what was typed earlier. The first load of a saved journey does not.
    setOwn(Object.fromEntries(Object.entries(own).filter(([k]) => !(changed.includes(k as keyof typeof heard) && was[k as keyof typeof heard]))));
  }
  const from = own.from ?? heard.from, to = own.to ?? heard.to, date = own.date ?? (heard.date || today), n = own.n ?? (heard.n || 1);
  const put = (v: Partial<typeof heard>) => setOwn((o) => ({ ...o, ...v }));
  const [time, setTime] = useState<Time>("any"), [type, setType] = useState<(typeof BUS_TYPES)[number] | "ANY">("ANY");
  const [prefs, setPrefs] = useState<TripPreferences>({}), [budget, setBudget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const last = addDays(today, windowDays), routes = usual.length ? usual : POPULAR;

  // A press while the assistant is still being greeted is kept, and runs as soon as it can.
  const [asked, setAsked] = useState(false), run = useRef(() => undefined as void);
  useEffect(() => { run.current = () => void act({ type: "search", source: from, destination: to, date, time, passengers: n, busType: type, preferences: { ...prefs, ...(budget && { maxFarePaise: Math.round(+budget * 100) }) } }); });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the waiting search is used up once
  useEffect(() => { if (asked && !busy) { setAsked(false); run.current(); } }, [asked, busy]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!from) x.from = "Choose where you are leaving from.";
    if (!to) x.to = "Choose where you are going."; else if (from === to) x.to = "Choose a different city from the one you are leaving.";
    if (!date) x.date = "Choose a travel date."; else if (date < today || date > last) x.date = `Choose a date in the next ${windowDays} days.`;
    if (budget && !(+budget > 0)) x.budget = "Enter an amount in rupees, or leave this empty.";
    setErrors(x);
    const first = Object.keys(x)[0];
    if (first) { (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus(); return; }
    setAsked(true);
  }
  const cities = CITIES.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.state}</option>);
  const days = [["Today", today], ["Tomorrow", addDays(today, 1)], ["Day after", addDays(today, 2)]] as const;
  return (
    <>
      <form onSubmit={submit} noValidate aria-label="Search buses" className="card grid gap-5 p-4 sm:p-6">
        <div className="grid items-start gap-x-3 gap-y-4 lg:grid-cols-[1.25fr_auto_1.25fr_1fr_auto]">
          <Field label="From" error={errors.from}>{(p) => <select {...p} className="field big" name="from" value={from} onChange={(e) => put({ from: e.target.value })}><option value="">Leaving from</option>{cities}</select>}</Field>
          <Button look="secondary" className="bg-panel px-3! max-lg:z-10 max-lg:-mt-2.5 max-lg:-mb-15 max-lg:justify-self-end lg:mt-9" onClick={() => put({ from: to, to: from })} aria-label="Swap the two cities"><ArrowUpDown className="size-5 lg:rotate-90" aria-hidden /></Button>
          <Field label="To" error={errors.to}>{(p) => <select {...p} className="field big" name="to" value={to} onChange={(e) => put({ to: e.target.value })}><option value="">Going to</option>{cities}</select>}</Field>
          <Field label="Travel date" error={errors.date}>{(p) => <input {...p} className="field big" name="date" type="date" min={today} max={last} value={date} onChange={(e) => put({ date: e.target.value })} />}</Field>
          <div role="group" aria-labelledby="count">
            <p id="count" className="mb-1.5 font-semibold">Passengers</p>
            <div className="flex min-h-15 items-center gap-2"><Button look="secondary" className="px-3!" aria-label="One fewer" disabled={n <= 1} onClick={() => put({ n: n - 1 })}><Minus className="size-5" aria-hidden /></Button><output aria-live="polite" className="min-w-8 text-center text-[1.3rem] font-bold">{n}</output><Button look="secondary" className="px-3!" aria-label="One more" disabled={n >= 6} onClick={() => put({ n: n + 1 })}><Plus className="size-5" aria-hidden /></Button></div>
          </div>
        </div>
        <div role="group" aria-label="Quick dates" className="flex flex-wrap gap-2">{days.map(([label, d]) => <button key={label} type="button" aria-pressed={date === d} onClick={() => put({ date: d })} className="chip">{label}</button>)}</div>
        <details className="[&[open]]:pb-2">
          <summary className="link inline-flex min-h-12 items-center">Time, bus type and more</summary>
          <div className="grid gap-6 pt-3">
            <Choices legend="Departure time" value={time} onChange={setTime} options={TIMES} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Bus type">{(p) => <select {...p} value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="ANY">Any bus</option>{BUS_TYPES.map((b) => <option key={b} value={b}>{BUS_TYPE_LABEL[b]}</option>)}</select>}</Field>
              <Field label="Highest fare per seat, in rupees (optional)" error={errors.budget}>{(p) => <input {...p} name="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ""))} />}</Field>
            </div>
            <fieldset><legend className="mb-2 font-semibold">Only show buses with</legend><div className="grid gap-2 sm:grid-cols-2">{PREFS.map(([k, l]) => <Check key={k} label={l} checked={Boolean(prefs[k])} onChange={(v) => setPrefs({ ...prefs, [k]: v || undefined })} />)}</div></fieldset>
          </div>
        </details>
        <Button type="submit" big busy={asked} className="w-full lg:w-auto lg:min-w-72 lg:justify-self-center"><Search className="size-6" aria-hidden />Search buses</Button>
      </form>
      <section aria-labelledby="routes" className="mt-8">
        <h2 id="routes" className="mb-3">{usual.length ? "Your usual routes" : "Popular routes"}</h2>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{routes.map((r) => <li key={r.source + r.destination}><button type="button" aria-pressed={from === r.source && to === r.destination} onClick={() => put({ from: r.source, to: r.destination })} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-panel px-4 text-left font-semibold hover:bg-raised aria-pressed:border-accent-ink aria-pressed:bg-tint"><span aria-hidden className="grid justify-items-center gap-0.5"><span className="size-2 rounded-full border-2 border-accent-ink" /><span className="h-3 w-0.5 bg-edge" /><span className="size-2 rounded-full bg-accent-ink" /></span>{cityName(r.source)} to {cityName(r.destination)}</button></li>)}</ul>
      </section>
    </>
  );
}
