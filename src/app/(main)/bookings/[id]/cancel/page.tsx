import type { Metadata } from "next";
import { CancelForm } from "@/components/booking/CancelForm";
import { Heading, LinkButton } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { cancellationText, rupees, shortDate } from "@/domain/format";
import { currentUser } from "@/lib/auth";
import { quoteCancellation } from "@/server/booking/service";
import { ownBooking } from "@/server/page";

export const metadata: Metadata = { title: "Cancel booking" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const b = await ownBooking(params);
  const trip = `${cityName(b.sourceId)} to ${cityName(b.destinationId)}, ${shortDate(b.travelDate)}`;
  const q = b.status === "CONFIRMED" ? await quoteCancellation(b.id, (await currentUser())!.id) : null;
  if (!q || q.departed) return <div className="max-w-2xl"><Heading>This booking cannot be cancelled</Heading><p className="text-soft">{q ? "The bus has already left." : "Only confirmed bookings can be cancelled."}</p><LinkButton className="mt-5" href={`/bookings/${b.id}`}>Back to booking</LinkButton></div>;
  return (
    <div className="max-w-2xl">
      <Heading sub={trip}>Cancel this booking?</Heading>
      <div className="card p-5">
        <dl className="grid grid-cols-[1fr_auto] gap-y-2"><dt>You paid</dt><dd className="text-right">{rupees(b.totalPaise)}</dd><dt>Operator's cancellation charge</dt><dd className="text-right">{rupees(q.chargePaise - q.feePaise)}</dd><dt>Service fee (not refundable)</dt><dd className="text-right">{rupees(q.feePaise)}</dd><dt className="border-t border-line pt-2 text-[1.2rem] font-bold">You get back</dt><dd className="border-t border-line pt-2 text-right text-[1.2rem] font-bold">{rupees(q.refundPaise)}</dd></dl>
      </div>
      <section className="my-6"><h2 className="mb-2">The operator's rules</h2><ul className="grid gap-1 text-soft">{cancellationText(b.trip.cancellation).map((t) => <li key={t}>{t}</li>)}</ul></section>
      <CancelForm id={b.id} refundPaise={q.refundPaise} />
    </div>
  );
}
