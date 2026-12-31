import { Fragment } from "react";
import { Facts } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { ASSISTANCE_LABEL, BUS_TYPE_LABEL, formatDate, formatTime, rupees } from "@/domain/format";
import type { BookingView } from "@/server/booking/view";

export function JourneyFacts({ b }: { b: BookingView }) {
  return <Facts items={[
    ["Route", `${cityName(b.sourceId)} to ${cityName(b.destinationId)}`], ["Date", formatDate(b.travelDate)], ["Operator", b.trip.operator.name], ["Bus", BUS_TYPE_LABEL[b.trip.type]],
    ["Board", b.boardingPoint && <Fragment key="v">{formatTime(b.boardingPoint.time)}, {b.boardingPoint.name}<span className="block font-normal text-soft">{b.boardingPoint.landmark}</span></Fragment>],
    ["Get down", b.droppingPoint && <Fragment key="v">{formatTime(b.droppingPoint.time)}, {b.droppingPoint.name}<span className="block font-normal text-soft">{b.droppingPoint.landmark}</span></Fragment>], [b.seats.length === 1 ? "Seat" : "Seats", b.seats.join(", ")],
  ]} />;
}
export function People({ b }: { b: BookingView }) {
  const lead = b.passengers[0];
  return <><ul className="grid gap-2">{b.passengers.map((p) => <li key={p.seatNumber}><span className="font-semibold">{p.name}</span>, {p.age}{p.gender && `, ${p.gender}`}. Seat {p.seatNumber}</li>)}</ul>{lead?.phone && <p className="mt-2 text-soft">Ticket goes to {lead.phone}{lead.email && ` and ${lead.email}`}</p>}{lead?.assistance.length > 0 && <p className="mt-2">Assistance requested: {lead.assistance.map((a) => ASSISTANCE_LABEL[a]).join(", ")}</p>}</>;
}
export function Price({ b }: { b: BookingView }) {
  return <dl className="grid grid-cols-[1fr_auto] gap-y-2"><dt>Fare for {b.seats.length} {b.seats.length === 1 ? "seat" : "seats"}</dt><dd className="text-right">{rupees(b.farePaise)}</dd><dt>Service fee (not refundable)</dt><dd className="text-right">{rupees(b.feePaise)}</dd><dt className="border-t border-line pt-2 text-[1.2rem] font-bold">Total</dt><dd className="border-t border-line pt-2 text-right text-[1.2rem] font-bold">{rupees(b.totalPaise)}</dd></dl>;
}
