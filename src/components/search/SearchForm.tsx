"use client";
import { ArrowUpDown, Minus, Plus, Search } from "lucide-react";
import { useState } from "react";
import { addDays } from "@/conversation/nlu/dates";
import { useJourney } from "@/components/providers/journey";
import { Button, Check, Choices, Field, Notice } from "@/components/ui";
import { CITIES } from "@/domain/cities";
import { BUS_TYPE_LABEL } from "@/domain/format";
import { BUS_TYPES, type TripPreferences } from "@/domain/types";

type Time = "early" | "morning" | "afternoon" | "evening" | "night" | "any";
export const TIMES: { value: Time; label: string; hint: string }[] = [
  { value: "any", label: "Any time", hint: "All day" }, { value: "early", label: "Early", hint: "4 to 7 AM" }, { value: "morning", label: "Morning", hint: "6 AM to 12 PM" },
  { value: "afternoon", label: "Afternoon", hint: "12 to 5 PM" }, { value: "evening", label: "Evening", hint: "5 to 8:30 PM" }, { value: "night", label: "Night", hint: "8 PM to 4 AM" },
];
export const PREFS: [keyof Omit<TripPreferences, "maxFarePaise">, string][] = [["accessible", "Wheelchair access confirmed by the operator"], ["lower", "Lower berth available"], ["toilet", "Toilet"], ["charging", "Charging point"], ["tracking", "Live tracking"]];

export function SearchForm({ today, windowDays, usual }: { today: string; windowDays: number; usual: { source: string; destination: string; label: string }[] }) {
  const { journey, act, busy, notice } = useJourney();
  const c = journey?.context;
  const [from, setFrom] = useState(c?.source ?? ""), [to, setTo] = useState(c?.destination ?? "");
  const [date, setDate] = useState(c?.travelDate ?? ""), [time, setTime] = useState<Time>("any");
  const [n, setN] = useState(c?.passengerCount ?? 1), [type, setType] = useState<(typeof BUS_TYPES)[number] | "ANY">("ANY");
  const [prefs, setPrefs] = useState<TripPreferences>({}), [budget, setBudget] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const last = addDays(today, windowDays);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!from) x.from = "Choose where you are leaving from.";
    if (!to) x.to = "Choose where you are going."; else if (from === to) x.to = "Choose a different city from the one you are leaving.";
    if (!date) x.date = "Choose a travel date."; else if (date < today || date > last) x.date = `Choose a date in the next ${windowDays} days.`;
    if (budget && !(+budget > 0)) x.budget = "Enter an amount in rupees, or leave this empty.";
    setErrors(x);
    const first = Object.keys(x)[0];
    if (first) { (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus(); return; }
    await act({ type: "search", source: from, destination: to, date, time, passengers: n, busType: type, preferences: { ...prefs, ...(budget && { maxFarePaise: Math.round(+budget * 100) }) } });
  }
  const cities = CITIES.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.state}</option>);
  return (
    <form onSubmit={submit} noValidate className="grid gap-7">
      {usual.length > 0 && <div><h2 className="mb-2 text-[1.05rem]">Your usual routes</h2><div className="flex flex-wrap gap-2">{usual.map((u) => <Button key={u.label} look="secondary" onClick={() => { setFrom(u.source); setTo(u.destination); }}>{u.label}</Button>)}</div></div>}
      <div className="card relative grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
        <Field label="From" error={errors.from}>{(p) => <select {...p} name="from" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose a city</option>{cities}</select>}</Field>
        <Button look="secondary" className="justify-self-center sm:mt-8" onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap the two cities"><ArrowUpDown className="size-5 sm:rotate-90" aria-hidden /></Button>
        <Field label="To" error={errors.to}>{(p) => <select {...p} name="to" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a city</option>{cities}</select>}</Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Field label="Travel date" error={errors.date}>{(p) => <input {...p} name="date" type="date" min={today} max={last} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
      <div className="mt-1 flex flex-wrap"><Button look="quiet" className="px-3!" onClick={() => setDate(today)}>Today</Button><Button look="quiet" className="px-3!" onClick={() => setDate(addDays(today, 1))}>Tomorrow</Button><Button look="quiet" className="px-3!" onClick={() => setDate(addDays(today, 2))}>Day after</Button></div>
        </div>
        <div role="group" aria-labelledby="count">
          <p id="count" className="mb-1.5 font-semibold">Passengers</p>
          <div className="flex items-center gap-3"><Button look="secondary" className="px-3!" aria-label="One fewer" disabled={n <= 1} onClick={() => setN(n - 1)}><Minus className="size-5" aria-hidden /></Button><output aria-live="polite" className="min-w-8 text-center text-[1.4rem] font-bold">{n}</output><Button look="secondary" className="px-3!" aria-label="One more" disabled={n >= 6} onClick={() => setN(n + 1)}><Plus className="size-5" aria-hidden /></Button></div>
        </div>
      </div>
      <Choices legend="Departure time" value={time} onChange={setTime} options={TIMES} />
      <Field label="Bus type">{(p) => <select {...p} value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="ANY">Any bus</option>{BUS_TYPES.map((b) => <option key={b} value={b}>{BUS_TYPE_LABEL[b]}</option>)}</select>}</Field>
      <details className="card px-5 [&[open]]:pb-5">
        <summary className="flex min-h-14 items-center font-semibold">More preferences</summary>
        <div className="grid gap-4 pt-1">
          <Field label="Highest fare per seat, in rupees" hint="Leave empty for any fare." error={errors.budget}>{(p) => <input {...p} name="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d]/g, ""))} />}</Field>
          <fieldset><legend className="mb-2 font-semibold">Only show buses with</legend><div className="grid gap-2 sm:grid-cols-2">{PREFS.map(([k, l]) => <Check key={k} label={l} checked={Boolean(prefs[k])} onChange={(v) => setPrefs({ ...prefs, [k]: v || undefined })} />)}</div></fieldset>
        </div>
      </details>
      {notice && <Notice tone="bad" live>{notice}</Notice>}
      <Button type="submit" big busy={busy}><Search className="size-6" aria-hidden />Find buses</Button>
    </form>
  );
}
