import type { Metadata } from "next";
import { JourneyFacts, People, Price } from "@/components/booking/BookingFacts";
import { Status } from "@/components/booking/Status";
import { Heading, LinkButton, Notice } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { rupees, shortDate } from "@/domain/format";
import { ownBooking } from "@/server/page";

export const metadata: Metadata = { title: "Booking details" };
const REFUND = { PENDING: "on its way to your original payment method", PROCESSED: "sent to your original payment method", FAILED: "delayed. We are retrying it automatically" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const b = await ownBooking(params);
  // eslint-disable-next-line react-hooks/purity -- rendered on the server for each request
  const upcoming = b.status === "CONFIRMED" && Date.parse(b.trip.departsAt) > Date.now();
  return (
    <div className="max-w-3xl">
      <Heading sub={`Booking ${b.reference}, ${shortDate(b.travelDate)}`}>{cityName(b.sourceId)} to {cityName(b.destinationId)}</Heading>
      <p className="mb-5 text-[1.1rem]"><Status s={b.status} /></p>
      {b.isDemo && <Notice tone="demo" className="mb-5">Demo booking. Nothing was reserved or charged.</Notice>}
      {b.failureReason && b.status !== "CONFIRMED" && <Notice tone="warn" className="mb-5">{b.failureReason}.</Notice>}
      {b.refunds.map((r) => <Notice key={r.updatedAt} tone={r.status === "FAILED" ? "warn" : "ok"} className="mb-5">{b.isDemo ? `Demo refund of ${rupees(r.amountPaise)}. No money moved.` : `Refund of ${rupees(r.amountPaise)} is ${REFUND[r.status as keyof typeof REFUND]}.${r.status === "PROCESSED" ? " Banks usually take 5 to 7 working days to show it." : ""}`}</Notice>)}
      {b.cancellation && b.cancellation.refundPaise === 0 && <Notice className="mb-5">This booking was cancelled. Under the operator's rules, no refund was due.</Notice>}
      <div className="card grid gap-6 p-5"><JourneyFacts b={b} /><section className="border-t border-line pt-5"><h2 className="mb-2">Passengers</h2><People b={b} /></section><section className="border-t border-line pt-5"><h2 className="mb-2">Price</h2><Price b={b} /></section></div>
      <div className="mt-6 flex flex-wrap gap-3">
        {b.status === "CONFIRMED" && <LinkButton href={`/ticket/${b.id}`}>View ticket</LinkButton>}
        {b.status === "CONFIRMED" && <LinkButton look="secondary" href={`/bookings/${b.id}/assistance`}>Travel help</LinkButton>}
        {upcoming && <LinkButton look="danger" href={`/bookings/${b.id}/cancel`}>Cancel booking</LinkButton>}
        <LinkButton look="quiet" href={`/help?ref=${b.reference}`}>Get support</LinkButton>
      </div>
    </div>
  );
}
