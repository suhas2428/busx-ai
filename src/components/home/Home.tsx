"use client";
import { Armchair, Mic, TicketCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { SearchForm, type Route } from "@/components/search/SearchForm";
import { LinkButton } from "@/components/ui";
import { VoicePrivacy } from "@/components/voice/Conversation";
import { cityName } from "@/domain/cities";
import { shortDate } from "@/domain/format";
import { screenFor } from "@/lib/screens";
import { LanguageBus } from "./LanguageBus";

let arrived = false;
/** An ordinary bus booking page. The assistant starts talking by itself, and fills in the same form as it listens. */
export function Home({ demo, ...form }: { demo: boolean; today: string; windowDays: number; usual: Route[] }) {
  const { prefs } = usePrefs(), { start, journey } = useJourney();
  const spoken = !prefs.textOnly && !prefs.screenReader;
  // Opening the app starts the conversation, every time. Coming back to this page from inside the app does not.
  useEffect(() => {
    if (arrived) return;
    arrived = true;
    if (spoken) void start();
    // Only the way the page was first opened matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const c = journey?.context, next = journey && !c?.completed ? screenFor(journey.reply.step, journey.context) : null;
  return (
    <>
      <div className="band">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 px-4 pt-4 pb-24 sm:pt-10 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:gap-x-10">
          <div className="contents md:block md:pb-6">
            <h1 className="max-md:flex-[1_1_9rem] text-[clamp(1.8rem,1.3rem+2.9vw,3.4rem)]">Book your bus ticket</h1>
            <p className="mt-2 max-w-[42ch] text-soft max-md:order-last max-md:basis-full md:text-[1.1rem]">Choose your route below, or just say it. “Chennai to Madurai, tomorrow night.”</p>
          </div>
          <LanguageBus className="w-full max-md:w-[9.5rem]" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4">
        <div className="relative -mt-20"><SearchForm {...form} /></div>
        {next && c?.source && c.destination && (
          <section aria-labelledby="resume" className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border-2 border-accent-ink bg-tint p-4">
            <div className="mr-auto"><h2 id="resume" className="text-[1.1rem]">Carry on with your booking</h2><p>{cityName(c.source)} to {cityName(c.destination)}{c.travelDate && `, ${shortDate(c.travelDate)}`}</p></div>
            <LinkButton href={next}>Continue booking</LinkButton>
          </section>
        )}
        <section aria-labelledby="ways" className="mt-12">
          <h2 id="ways" className="mb-4">Good to know</h2>
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">{FACTS.map(([Icon, title, text]) => <li key={title} className="flex gap-3"><Icon className="mt-0.5 size-6 shrink-0 text-accent-ink" aria-hidden /><div><h3>{title}</h3><p className="text-soft">{text}</p></div></li>)}</ul>
        </section>
        <div className="mt-10 grid gap-3 border-t border-line pt-6 text-soft">
          {spoken && <VoicePrivacy className="max-w-[75ch]" />}
          <p><Link href="/how-it-works" className="link">How it works</Link>{demo && ". This is a demo. Buses, payments and messages are simulated."}</p>
        </div>
      </div>
    </>
  );
}
const FACTS = [
  [Mic, "Speak the whole booking", "The assistant asks, listens and books with you, from route to payment."],
  [Armchair, "Pick your own seat", "See window seats, lower berths and seats reserved for women."],
  [TicketCheck, "Ticket on your phone", "Your ticket and PNR stay under My trips."],
  [Undo2, "Know the refund first", "Each bus shows what you get back if you cancel."],
] as const;
