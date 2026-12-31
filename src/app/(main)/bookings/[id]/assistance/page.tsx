import type { Metadata } from "next";
import { Phone } from "lucide-react";
import { TripFacts } from "@/components/booking/TripFacts";
import { Heading, Notice } from "@/components/ui";
import { ASSISTANCE_LABEL, FACILITY_LABEL, formatTime } from "@/domain/format";
import { getSettings } from "@/lib/settings";
import { ownBooking } from "@/server/page";

export const metadata: Metadata = { title: "Travel help" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const b = await ownBooking(params), { supportPhone } = await getSettings();
  const lead = b.passengers[0], op = b.trip.operator, p = b.boardingPoint;
  const calls = [["National emergency number", "112", "Police, fire and ambulance"], op.contactPhone && [op.name, op.contactPhone, "Your bus operator"], supportPhone && ["BUSX AI support", supportPhone, "Booking and payment problems"], lead?.emergencyContact && ["Your emergency contact", lead.emergencyContact, "The person you added to this booking"]].filter(Boolean) as string[][];
  return (
    <div className="max-w-3xl">
      <Heading sub="Everything here comes from your booking. BUSX AI is not an emergency service and does not alert anyone for you.">Travel help</Heading>
      <section><h2 className="mb-3">Call someone</h2><ul className="grid gap-3 sm:grid-cols-2">{calls.map(([n, num, d]) => <li key={n}><a href={`tel:${num}`} className="card flex min-h-20 items-center gap-4 p-4 hover:bg-raised"><Phone className="size-7 shrink-0 text-accent-ink" aria-hidden /><span><span className="block font-bold">{n}: {num}</span><span className="text-soft">{d}</span></span></a></li>)}</ul>
        {!op.contactPhone && <Notice className="mt-3">{op.name} has not given a phone number.{b.isDemo && " It is a sample operator."}</Notice>}</section>
      <section className="mt-8"><h2 className="mb-3">Your trip, question by question</h2><TripFacts items={[
        ["When should I be at the stop?", p ? `By ${formatTime(new Date(Date.parse(p.time) - 15 * 60_000))}. The bus leaves ${p.name} at ${formatTime(p.time)}.` : null], ["Where do I board?", p ? `${p.name}. ${p.landmark}.${p.stepFree ? " This stop has step-free access." : ""}` : null],
        ["What is my seat?", b.seats.join(", ")], ["When do I arrive?", b.droppingPoint && `About ${formatTime(b.droppingPoint.time)} at ${b.droppingPoint.name}. ${b.droppingPoint.landmark}.`],
        ["What has the operator confirmed for access?", b.trip.accessibility.length ? b.trip.accessibility.map((a) => FACILITY_LABEL[a]).join(", ") : "Nothing. Call the operator before you travel if you need help."],
        ["What help did I ask for?", lead?.assistance.length ? `${lead.assistance.map((a) => ASSISTANCE_LABEL[a]).join(", ")}. This was passed to the operator with your booking. Call them to check it is ready.` : null],
      ]} /></section>
    </div>
  );
}
