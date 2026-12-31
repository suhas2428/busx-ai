import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChooseBus } from "@/components/booking/ChooseBus";
import { Facilities, TimeLine } from "@/components/booking/TripBits";
import { Heading, LinkButton, Notice } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { BUS_TYPE_LABEL, cancellationText, formatTime, rupees, shortDate } from "@/domain/format";
import type { StopPoint } from "@/domain/types";
import { busProvider } from "@/server/bus";

export const metadata: Metadata = { title: "Bus details" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await busProvider().getTrip(decodeURIComponent((await params).id));
  if (!t) notFound();
  return (
    <>
      <Heading sub={`${BUS_TYPE_LABEL[t.type]}. ${cityName(t.sourceId)} to ${cityName(t.destinationId)}, ${shortDate(t.travelDate)}.`}>{t.operator.name}</Heading>
      {t.isDemo && <Notice tone="demo" className="mb-4">A sample bus for this demo. It is not a real service.</Notice>}
      <div className="card p-5"><TimeLine trip={t} /><div className="mt-4 flex flex-wrap items-baseline justify-between gap-2"><p><span className="text-[1.6rem] font-bold">{rupees(t.farePaise)}</span> <span className="text-soft">per seat</span></p><p className="font-semibold">{t.seatsAvailable} seats available</p></div>{t.rating && <p className="mt-1 text-soft">Rated {t.rating} out of 5 by passengers</p>}</div>
      <section className="mt-7"><h2 className="mb-3">Facilities</h2><Facilities trip={t} all />{!t.accessibility.includes("wheelchair_access") && <p className="mt-3 text-soft">The operator has not confirmed wheelchair access on this bus.</p>}</section>
      <div className="mt-7 grid gap-7 sm:grid-cols-2"><Stops title="Boarding points" list={t.boardingPoints} /><Stops title="Dropping points" list={t.droppingPoints} /></div>
      <section className="mt-7"><h2 className="mb-3">If you cancel</h2><ul className="grid gap-1.5">{cancellationText(t.cancellation).map((x) => <li key={x}>{x}</li>)}</ul></section>
      <div className="mt-8 flex flex-wrap gap-3"><ChooseBus id={t.id} /><LinkButton big look="secondary" href="/book/results">Back to results</LinkButton></div>
    </>
  );
}
function Stops({ title, list }: { title: string; list: StopPoint[] }) {
  return <section><h2 className="mb-3">{title}</h2><ul className="grid gap-3">{list.map((p) => <li key={p.id}><span className="font-semibold">{formatTime(p.time)}, {p.name}</span><span className="block text-soft">{p.landmark}{p.stepFree && ". Step-free access"}</span></li>)}</ul></section>;
}
