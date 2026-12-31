"use client";
import { useJourney } from "@/components/providers/journey";
import { cityName } from "@/domain/cities";
import { BUS_TYPE_LABEL, shortDate } from "@/domain/format";

/** What the assistant has understood, as stops along a route. Each one can be changed. */
export function SoFar() {
  const { journey, act, busy } = useJourney();
  const c = journey!.context;
  const t = c.departureTimeRange, clock = (m: number) => `${Math.floor((m % 1440) / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m % 1440 < 720 ? "AM" : "PM"}`;
  const TIME = { early: "Early morning", morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night", any: "Any time" } as Record<string, string>;
  const rows = [
    ["Route", c.source || c.destination ? `${c.source ? cityName(c.source) : "?"} to ${c.destination ? cityName(c.destination) : "?"}` : null, "route"],
    ["Date", c.travelDate && shortDate(c.travelDate), "date"],
    ["Time", t && (t.label === "exact" ? `${clock(t.from)} to ${clock(t.to)}` : TIME[t.label]), "time"],
    ["Passengers", c.passengerCount && String(c.passengerCount), "passengers"],
    ["Bus", c.busType && (c.busType === "ANY" ? "Any bus" : BUS_TYPE_LABEL[c.busType]), "busType"],
  ] as const;
  return (
    <section aria-labelledby="sofar" className="card h-fit p-5">
      <h2 id="sofar">Your journey so far</h2>
      <ul className="mt-4">
        {rows.map(([label, value, target], i) => (
          <li key={label} className="relative flex min-h-14 items-center gap-4 pl-8">
            {i < rows.length - 1 && <span aria-hidden className={`absolute top-1/2 left-[9px] h-full w-1 ${rows[i + 1][1] ? "bg-accent-ink" : "bg-line"}`} />}
            <span aria-hidden className={`absolute left-0 size-[22px] rounded-full border-[3px] ${value ? "border-accent-ink bg-accent-ink" : "border-edge bg-panel"}`} />
            <span className="min-w-0 flex-1"><span className="block text-[0.9rem] text-soft">{label}</span><span className={value ? "font-semibold" : "text-soft"}>{value ?? "Not yet"}</span></span>
            {value && <button type="button" aria-disabled={busy} onClick={() => void act({ type: "edit", target }, { said: `Change ${label.toLowerCase()}` })} className="link min-h-11 px-1" aria-label={`Change ${label.toLowerCase()}`}>Change</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
