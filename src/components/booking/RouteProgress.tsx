"use client";
import { ArrowLeftRight, Check } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useJourney } from "@/components/providers/journey";
import { cityName } from "@/domain/cities";
import { shortDate } from "@/domain/format";

const STOPS = [["Bus", "/book/results"], ["Stops", "/book/points"], ["Seats", "/book/seats"], ["Details", "/book/passengers"], ["Review", "/book/summary"], ["Pay", "/book/payment"]] as const;

/** Booking progress drawn as a route, with each step as a stop along it. */
export function RouteProgress() {
  const path = usePathname(), { journey } = useJourney();
  const found = STOPS.findIndex(([, p]) => path.startsWith(p));
  const at = path.startsWith("/book/confirmation") ? STOPS.length : path.startsWith("/book/processing") ? 5 : path.startsWith("/book/bus") ? 0 : found;
  const c = journey?.context;
  return (
    <div className="mb-7">
      {c?.source && c.destination && <div className="mb-5 flex items-center gap-3 rounded-xl border border-line bg-panel py-1.5 pr-2 pl-4"><p className="mr-auto flex min-w-0 flex-wrap items-baseline gap-x-3"><span className="text-[1.15rem] font-bold">{cityName(c.source)} to {cityName(c.destination)}</span><span className="text-soft">{c.travelDate && shortDate(c.travelDate)}{c.passengerCount ? `, ${c.passengerCount} ${c.passengerCount === 1 ? "passenger" : "passengers"}` : ""}</span></p>{at === 0 && <Link href="/" className="link inline-flex min-h-12 shrink-0 items-center gap-1.5 px-2"><ArrowLeftRight className="size-4.5" aria-hidden />Change<span className="sr-only"> route or date</span></Link>}</div>}
      <ol className="isolate flex" aria-label="Booking progress">
        {STOPS.map(([label], i) => (
          <li key={label} aria-current={i === at ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 && <span aria-hidden className={`absolute -z-10 top-3 right-1/2 h-1 w-full -translate-y-1/2 ${i <= at ? "bg-accent-ink" : "bg-line"}`} />}
            <span aria-hidden className={`relative grid size-6 place-items-center rounded-full border-[3px] ${i < at ? "border-accent-ink bg-accent-ink text-bg" : i === at ? "border-accent-ink bg-bg" : "border-edge bg-bg"}`}>{i < at ? <Check className="size-3.5" strokeWidth={4} /> : i === at ? <span className="size-2 rounded-full bg-accent-ink" /> : null}</span>
            <span className={`text-[0.86rem] ${i === at ? "font-bold" : "text-soft"}`}>{label}<span className="sr-only">{i < at ? ", done" : i === at ? ", current step" : ""}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}
