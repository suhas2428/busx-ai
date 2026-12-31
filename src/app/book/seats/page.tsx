"use client";
import { StepGate } from "@/components/booking/StepGate";
import { SeatKey, SeatMap, describe } from "@/components/booking/SeatMap";
import { useJourney } from "@/components/providers/journey";
import { Button, Heading } from "@/components/ui";
import { rupees } from "@/domain/format";
import type { Journey } from "@/server/conversation";

export default function Page() { return <StepGate steps={["SEATS"]} back={{ label: "Change seats", target: "seats" }}>{(j) => <Seats j={j} />}</StepGate>; }
function Seats({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context, seats = j.view.seats ?? [], n = c.passengerCount!;
  const chosen = seats.filter((s) => c.selectedSeats.includes(s.number)), left = n - chosen.length;
  // The best free seat for what the passenger said they want.
  const pick = (test: (s: (typeof seats)[number]) => boolean) => seats.find((s) => s.state === "available" && !s.ladiesOnly && !c.selectedSeats.includes(s.number) && test(s));
  const quick = [["Window seat", pick((s) => s.position === "WINDOW")], ["Lower berth", pick((s) => s.deck === "LOWER")], ["Any seat", pick(() => true)]] as const;
  return (
    <>
      <Heading sub="Tap a seat, or say its number. You can also ask for a window seat or a lower berth.">{n === 1 ? "Choose your seat" : `Choose ${n} seats`}</Heading>
      <SeatKey />
      <div className="my-5 flex flex-wrap items-center gap-2"><span className="font-semibold">Pick for me:</span>{quick.map(([l, s]) => s && <Button key={l} look="secondary" aria-disabled={busy} disabled={left === 0} onClick={() => void act({ type: "toggleSeat", seat: s.number }, { said: l })}>{l}</Button>)}</div>
      <SeatMap seats={seats} chosen={c.selectedSeats} busy={busy} onToggle={(seat) => void act({ type: "toggleSeat", seat }, { said: seat })} />
      <div className={`card mt-6 flex items-center gap-4 p-4 lg:sticky lg:bottom-4 ${chosen.length ? "sticky bottom-26" : ""}`}>
        <div className="mr-auto" role="status">{chosen.length ? <><p className="font-bold">{chosen.map((s) => s.number).join(", ")}: {rupees(chosen.reduce((a, s) => a + s.farePaise, 0))}</p><p className="text-soft">{left ? `Choose ${left} more` : chosen.length === 1 ? describe(chosen[0]) : "All seats chosen"}</p></> : <p className="text-soft">No seat chosen yet</p>}</div>
        <Button disabled={left > 0} busy={busy} onClick={() => void act({ type: "holdSeats" })}>Hold {n === 1 ? "this seat" : "these seats"}</Button>
      </div>
    </>
  );
}
