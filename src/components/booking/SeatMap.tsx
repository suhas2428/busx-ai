"use client";
import { motion } from "framer-motion";
import { Check, Lock, Venus, X } from "lucide-react";
import { useRef } from "react";
import type { SeatInfo } from "@/domain/types";

export function describe(s: SeatInfo) {
  return [s.deck === "SINGLE" ? "" : s.deck === "LOWER" ? "lower berth" : "upper berth", s.position === "WINDOW" ? "window" : "aisle", s.ladiesOnly && "reserved for women"].filter(Boolean).join(", ");
}
/**
 * Buttons in a grid, each fully described in words. Arrow keys move between neighbours; Tab leaves the map.
 * Taken seats stay reachable, so a screen reader user can tell what is around them.
 */
export function SeatMap({ seats, chosen, onToggle, busy }: { seats: SeatInfo[]; chosen: string[]; onToggle(n: string): void; busy: boolean }) {
  const decks = (["LOWER", "UPPER", "SINGLE"] as const).filter((d) => seats.some((s) => s.deck === d));
  return <div className="flex flex-wrap gap-6">{decks.map((d) => <Deck key={d} deck={d} seats={seats.filter((s) => s.deck === d)} chosen={chosen} onToggle={onToggle} busy={busy} />)}</div>;
}
function Deck({ deck, seats, chosen, onToggle, busy }: { deck: SeatInfo["deck"]; seats: SeatInfo[]; chosen: string[]; onToggle(n: string): void; busy: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const rows = [...new Set(seats.map((s) => s.row))].sort((a, b) => a - b), cols = Math.max(...seats.map((s) => s.col)) + 1;
  const berth = deck !== "SINGLE", title = deck === "LOWER" ? "Lower deck" : deck === "UPPER" ? "Upper deck" : "Seats";
  const entry = seats.find((s) => chosen.includes(s.number)) ?? seats.find((s) => s.state === "available") ?? seats[0];
  const move = (e: React.KeyboardEvent, s: SeatInfo) => {
    const [dr, dc] = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key] ?? [0, 0];
    if (!dr && !dc) return;
    e.preventDefault();
    const near = seats.filter((x) => (dr ? (x.row - s.row) * dr > 0 : x.row === s.row && (x.col - s.col) * dc > 0)).sort((a, b) => Math.abs(a.row - s.row) * 10 + Math.abs(a.col - s.col) - (Math.abs(b.row - s.row) * 10 + Math.abs(b.col - s.col)))[0];
    if (near) box.current?.querySelector<HTMLElement>(`[data-seat="${near.number}"]`)?.focus();
  };
  return (
    <section aria-labelledby={`deck-${deck}`} className="rounded-t-[2.2rem] rounded-b-2xl border-2 border-edge bg-panel p-4 pt-5">
      <h2 id={`deck-${deck}`} className="mb-1 text-[1.1rem]">{title}</h2>
      <div className="mb-3 flex items-center justify-between border-b border-dashed border-edge pb-3 text-[0.9rem] text-soft"><span>{deck === "UPPER" ? "Front of the bus" : "Front of the bus, driver"}</span>{deck !== "UPPER" && <Wheel />}</div>
      <div ref={box} role="group" aria-label={`${title}. Use the arrow keys to move between seats.`} className="grid gap-2">
        {rows.map((r) => (
          <div key={r} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, 3.1rem)` }}>
            {seats.filter((s) => s.row === r).map((s) => {
              const on = chosen.includes(s.number), free = s.state === "available";
              return (
                <motion.button key={s.number} type="button" data-seat={s.number} tabIndex={s.number === entry.number ? 0 : -1} aria-pressed={on} aria-disabled={!free || undefined} aria-busy={busy || undefined} onKeyDown={(e) => move(e, s)} onClick={() => free && !busy && onToggle(s.number)} whileTap={free ? { scale: 0.92 } : undefined}
                  aria-label={`${berth ? "" : "Seat "}${s.number}, ${describe(s)}. ${on ? "Selected" : free ? "Available" : s.state === "locked" ? "Held by someone else" : "Booked"}`} style={{ gridColumn: s.col + 1 }}
                  className={`seat relative flex flex-col items-center justify-center gap-0.5 rounded-[0.7rem] border-2 text-[0.92rem] font-bold ${berth ? "h-19" : "h-13"} ${on ? "border-accent bg-accent text-on-accent" : free ? (s.ladiesOnly ? "border-dashed border-warn-ink" : "border-edge") : "cursor-not-allowed border-line bg-raised text-soft"} ${free && !on ? "hover:bg-tint" : ""}`}>
                  <span>{s.number}</span>
                  {on ? <Check className="size-4" strokeWidth={3.5} aria-hidden /> : s.state === "booked" ? <X className="size-4" aria-hidden /> : s.state === "locked" ? <Lock className="size-3.5" aria-hidden /> : s.ladiesOnly ? <Venus className="size-4 text-warn-ink" aria-hidden /> : null}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
/** The driver's steering wheel, at the front right as on Indian roads. */
function Wheel() { return <svg viewBox="0 0 32 32" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="16" cy="16" r="12.5" /><circle cx="16" cy="16" r="3.2" /><path d="M12.800 16H3.800M19.200 16h9M16 19.200v9" /></svg>; }
export function SeatKey() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.95rem]" aria-label="Seat map key">
      <li className="flex items-center gap-2"><Box c="border-edge" />Available</li><li className="flex items-center gap-2"><Box c="border-accent bg-accent text-on-accent"><Check className="size-4" /></Box>Selected</li>
      <li className="flex items-center gap-2"><Box c="border-line bg-raised text-soft"><X className="size-4" /></Box>Booked</li><li className="flex items-center gap-2"><Box c="border-line bg-raised text-soft"><Lock className="size-3.5" /></Box>Held by someone else</li><li className="flex items-center gap-2"><Box c="border-dashed border-warn-ink text-warn-ink"><Venus className="size-4" /></Box>Reserved for women</li>
    </ul>
  );
}
function Box({ c, children }: { c: string; children?: React.ReactNode }) { return <span aria-hidden className={`grid size-7 place-items-center rounded-lg border-2 ${c}`}>{children}</span>; }
