"use client";
import { useEffect } from "react";
import { useJourney } from "@/components/providers/journey";
import { Button } from "@/components/ui";
export function ChooseBus({ id }: { id: string }) {
  const { journey, open, act, busy } = useJourney();
  useEffect(() => { if (!journey) void open(); }, [journey, open]);
  const listed = journey?.context.order.includes(id);
  if (journey && !listed) return <p className="w-full text-soft">This bus is not in your current search. Search for this route to book it.</p>;
  return <Button big busy={busy} disabled={!journey} onClick={() => void act({ type: "selectTrip", tripId: id }, { said: "This bus" })}>Choose this bus</Button>;
}
