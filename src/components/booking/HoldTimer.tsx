"use client";
import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { Button } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

/** Time left on the seats. Announced at two minutes, not every second, and it can be extended. */
export function HoldTimer({ bookingId, until }: { bookingId: string; until: string }) {
  const { act, live } = useJourney();
  const [end, setEnd] = useState(() => Date.parse(until)), [now, setNow] = useState(() => Date.now()), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const [seen, setSeen] = useState(until);
  if (seen !== until) { setSeen(until); setEnd(Date.parse(until)); }
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.round((end - now) / 1000)), over = left === 0;
  // The server decides what happens when the hold ends.
  useEffect(() => { if (over) void act({ type: "command", name: "refresh" }); }, [over, act]);
  const low = left <= 120;
  async function extend() {
    setBusy(true);
    try { const r = await api<{ expiresAt: string }>(`/api/bookings/${bookingId}/extend`, { method: "POST" }); setEnd(Date.parse(r.expiresAt)); setMsg("You have more time."); } catch (e) { setMsg(messageOf(e)); }
    setBusy(false);
  }
  // Answering by voice takes longer, and nobody listening can see this clock run down.
  const asked = useRef("");
  useEffect(() => { if (live && low && !over && asked.current !== until) { asked.current = until; void extend(); } });
  return (
    <div className={`mb-5 flex flex-wrap items-center gap-x-3 rounded-2xl border py-1 pl-4 pr-1 ${low ? "border-warn-ink" : "border-line"}`}>
      <Clock className={`size-5 ${low ? "text-warn-ink" : "text-soft"}`} aria-hidden />
      <p className="mr-auto"><span role="timer" aria-live="off">Seats held for <span className="font-bold tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span></span></p>
      <Button look="quiet" busy={busy} disabled={over} onClick={extend}>Add time</Button>
      <p role="status" className={msg ? "w-full text-soft" : "sr-only"}>{msg || (low && !over ? "Less than two minutes left to hold your seats. Choose Add time to extend." : "")}</p>
    </div>
  );
}
