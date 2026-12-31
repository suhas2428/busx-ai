import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { JourneyFacts } from "@/components/booking/BookingFacts";
import { Celebrate } from "@/components/booking/Celebrate";
import { TicketActions } from "@/components/booking/TicketActions";
import { Heading, LinkButton, Notice } from "@/components/ui";
import { shareText } from "@/lib/share";
import { ownBooking } from "@/server/page";

export const metadata: Metadata = { title: "Booking confirmed" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const b = await ownBooking(params);
  // This page exists only for bookings that the server and the operator have confirmed.
  if (b.status !== "CONFIRMED") redirect(`/bookings/${b.id}`);
  return (
    <div className="max-w-3xl">
      <Celebrate />
      <Heading sub="Congratulations! Your bus ticket has been successfully booked.">Your journey is confirmed</Heading>
      {b.isDemo && <Notice tone="demo" className="mb-5">This is a demo booking. No seat was reserved with a real operator and no money was charged.</Notice>}
      <div className="card mb-6 p-5"><p className="mb-4 border-b border-line pb-4"><span className="text-soft">PNR</span><span className="block text-[1.8rem] leading-tight font-bold tracking-wider" aria-label={(b.pnr ?? b.reference).split("").join(" ")}>{b.pnr ?? b.reference}</span></p><JourneyFacts b={b} /></div>
      <TicketActions id={b.id} reference={b.reference} share={shareText(b)} hasEmail={Boolean(b.passengers[0]?.email)} />
      <div className="mt-6 flex flex-wrap gap-3"><LinkButton href={`/ticket/${b.id}`}>View ticket</LinkButton><LinkButton look="secondary" href={`/bookings/${b.id}/assistance`}>Travel help</LinkButton><LinkButton look="quiet" href="/">Return home</LinkButton></div>
    </div>
  );
}
