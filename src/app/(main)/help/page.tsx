import type { Metadata } from "next";
import { SupportForm } from "@/components/account/SupportForm";
import { Heading } from "@/components/ui";
import { getSettings } from "@/lib/settings";
export const metadata: Metadata = { title: "Help and support" };
const FAQ = [
  ["What can I say to the assistant?", "Say where and when you want to travel, or answer its questions. “Repeat”, “go cheaper”, “tell me more about the second one”, “change the date”, “speak in Tamil” and “start over” all work at any point."],
  ["Can I book without speaking?", "Yes. Every step can be done by typing, tapping or using a keyboard. Turn on Text only in settings if you prefer silence."],
  ["When am I charged?", "Only when you press Pay on the payment screen, or say “pay now” after the assistant has told you the total. Saying yes is not enough."],
  ["I paid, but my ticket is not confirmed.", "We keep asking the operator. If they cannot confirm your seats, the full amount is returned to the same payment method. You can follow it under My trips."],
  ["Why does it say my seat was taken?", "Seats are held for you only after you choose Hold. If someone else holds a seat first, pick another one. Nothing is charged."],
  ["Is my disability shared?", "Only if you choose an assistance option, and only with the bus operator for that trip. You are never required to tell us."],
  ["How do I cancel?", "Open the trip under My trips and choose Cancel booking, or tell the assistant. You see the exact refund before you decide."],
];
export default async function Page({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams, { supportPhone } = await getSettings();
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="-mb-6"><Heading>Help and support</Heading></div>
      <section aria-label="Common questions" className="card divide-y divide-line px-5">{FAQ.map(([q, a]) => <details key={q}><summary className="min-h-14 py-4 font-semibold">{q}</summary><p className="pb-4 text-soft">{a}</p></details>)}</section>
      <section><h2 className="mb-1">Send us a message</h2><p className="mb-4 text-soft">{supportPhone ? <>Or call <a className="link" href={`tel:${supportPhone}`}>{supportPhone}</a>.</> : "Include your booking reference if you have one."} In an emergency, call <a className="link" href="tel:112">112</a>.</p><SupportForm reference={typeof ref === "string" ? ref.slice(0, 20) : ""} /></section>
    </div>
  );
}
