import { Accessibility, BedDouble, BusFront, Cable, Droplets, MapPinned, Toilet, Volume2, Wifi, HandHelping, Armchair, type LucideIcon } from "lucide-react";
import { AMENITY_LABEL, FACILITY_LABEL, duration, formatTime } from "@/domain/format";
import type { Trip } from "@/domain/types";

const ICON: Record<string, LucideIcon> = { toilet: Toilet, charging: Cable, tracking: MapPinned, wifi: Wifi, water: Droplets, blanket: BedDouble, wheelchair_access: Accessibility, boarding_assistance: HandHelping, priority_seating: Armchair, audio_announcements: Volume2 };

/** Departure and arrival at the two ends of a route line. */
export function TimeLine({ trip }: { trip: Trip }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <p><span className="sr-only">Departs </span><span className="text-[1.45rem] font-bold whitespace-nowrap">{formatTime(trip.departsAt)}</span></p>
      <div className="min-w-14 flex-1 text-center"><span className="text-[0.88rem] whitespace-nowrap text-soft">{duration(trip.durationMin)}</span><span aria-hidden className="relative mb-2.5 block h-1 rounded-full bg-edge"><span className="absolute top-1/2 left-0 size-3 -translate-y-1/2 rounded-full bg-edge" /><span className="absolute top-1/2 right-0 size-3 -translate-y-1/2 rounded-full bg-edge" /></span></div>
      <p><span className="sr-only">Arrives </span><span className="text-[1.45rem] font-bold whitespace-nowrap">{formatTime(trip.arrivesAt)}</span></p>
    </div>
  );
}
export function Facilities({ trip, all }: { trip: Trip; all?: boolean }) {
  const items = [...trip.accessibility.map((k) => [k, FACILITY_LABEL[k], true] as const), ...trip.amenities.map((k) => [k, AMENITY_LABEL[k], false] as const)];
  if (!items.length) return <p className="text-soft">The operator lists no extra facilities.</p>;
  return <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[0.95rem]">{(all ? items : items.slice(0, 5)).map(([k, label, access]) => { const Icon = ICON[k] ?? BusFront; return <li key={k} className={`inline-flex items-center gap-1.5 ${access ? "font-semibold text-accent-ink" : "text-soft"}`}><Icon className="size-4.5 shrink-0" aria-hidden />{label}</li>; })}{!all && items.length > 5 && <li className="text-soft">and {items.length - 5} more</li>}</ul>;
}
