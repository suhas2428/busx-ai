import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { People } from "@/components/booking/BookingFacts";
import { TicketActions } from "@/components/booking/TicketActions";
import { Facts, Heading, LinkButton } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { BUS_TYPE_LABEL, cancellationText, formatDate, formatTime, rupees } from "@/domain/format";
import { shareText } from "@/lib/share";
import { getSettings } from "@/lib/settings";
import { ownBooking } from "@/server/page";

export const metadata: Metadata = { title: "Ticket" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const b = await ownBooking(params);
  if (b.status !== "CONFIRMED") notFound();
  const phone = b.trip.operator.contactPhone, { supportPhone } = await getSettings();
  return (
    <div className="mx-auto max-w-2xl">
      <Heading>Your ticket</Heading>
      <article className="card overflow-hidden" aria-label={`Ticket from ${cityName(b.sourceId)} to ${cityName(b.destinationId)}`}>
        {b.isDemo && <p className="bg-warn-ink px-5 py-2 text-center font-bold text-bg">Demo ticket. Not valid for travel.</p>}
        <div className="p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4"><div><p className="text-soft">PNR</p><p className="text-[1.9rem] leading-tight font-bold tracking-wider">{b.pnr ?? b.reference}</p></div><LogoMark className="size-12" /></div>
          <div className="my-6 grid grid-cols-[auto_1fr_auto] items-center gap-3">
            <div><p className="text-[1.5rem] leading-tight font-bold">{cityName(b.sourceId)}</p><p className="font-semibold">{formatTime(b.boardingPoint!.time)}</p></div>
            <span aria-hidden className="relative h-1 rounded-full bg-accent-ink"><span className="absolute top-1/2 left-0 size-3.5 -translate-y-1/2 rounded-full bg-accent-ink" /><span className="absolute top-1/2 right-0 size-3.5 -translate-y-1/2 rounded-full bg-accent-ink" /></span>
            <div className="text-right"><p className="text-[1.5rem] leading-tight font-bold">{cityName(b.destinationId)}</p><p className="font-semibold">{formatTime(b.droppingPoint!.time)}</p></div>
          </div>
          <Facts items={[
            ["Travel date", formatDate(b.travelDate)], [b.seats.length === 1 ? "Seat" : "Seats", b.seats.join(", ")], ["Operator", b.trip.operator.name], ["Bus", BUS_TYPE_LABEL[b.trip.type]],
            ["Boarding point", <Fragment key="v">{b.boardingPoint!.name}<span className="block font-normal text-soft">{b.boardingPoint!.landmark}</span></Fragment>], ["Dropping point", <Fragment key="v">{b.droppingPoint!.name}<span className="block font-normal text-soft">{b.droppingPoint!.landmark}</span></Fragment>],
            ["Booking reference", b.reference], ["Payment", `${rupees(b.totalPaise)}, ${b.isDemo ? "demo, nothing charged" : "paid"}`],
          ]} />
          <section className="mt-6 border-t-2 border-dashed border-line pt-5"><h2 className="mb-2">Passengers</h2><People b={b} /></section>
          <section className="mt-5"><h2 className="mb-2">Contacts</h2><p>{phone ? <>Bus operator: <a className="link" href={`tel:${phone}`}>{phone}</a></> : "The operator has not given a phone number."}</p>{supportPhone && <p>BUSX AI support: <a className="link" href={`tel:${supportPhone}`}>{supportPhone}</a></p>}</section>
          <section className="mt-5"><h2 className="mb-2">If you cancel</h2><ul className="grid gap-1 text-soft">{cancellationText(b.trip.cancellation).map((t) => <li key={t}>{t}</li>)}</ul></section>
        </div>
      </article>
      <div className="mt-6"><TicketActions id={b.id} reference={b.reference} share={shareText(b)} hasEmail={Boolean(b.passengers[0]?.email)} /></div>
      <div className="no-print mt-3 flex flex-wrap gap-3"><LinkButton look="quiet" href={`/bookings/${b.id}`}>Booking details</LinkButton><LinkButton look="quiet" href={`/bookings/${b.id}/assistance`}>Travel help</LinkButton></div>
    </div>
  );
}
