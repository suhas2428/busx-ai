"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Accessibility, Mic } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { AccessibilityOptions } from "@/components/settings/AccessibilityOptions";
import { Button, LinkButton } from "@/components/ui";
import { VoicePrivacy } from "@/components/voice/Conversation";
import { VoiceLine } from "@/components/voice/VoiceLine";
import { LANGUAGES } from "@/domain/languages";
import { Intro } from "./Intro";

let arrived = false;
export function Welcome({ demo }: { demo: boolean }) {
  const { prefs, set } = usePrefs();
  const { start: talk, saying, live } = useJourney();
  const router = useRouter();
  // Shown once per device, and never to someone who asked for less motion.
  const [intro, setIntro] = useState(!prefs.introSeen && !prefs.reducedMotion);
  const [first] = useState(() => typeof window !== "undefined" && !arrived);
  const spoken = !prefs.textOnly && !prefs.screenReader;
  // The voice does not wait for the pictures. Once they are over, the conversation gets the whole screen.
  const done = useCallback(() => { setIntro(false); set({ introSeen: true }); if (first && spoken) router.push("/assistant"); }, [set, first, spoken, router]);
  // The press itself lets the browser play the voice.
  const start = useCallback(() => { set({ introSeen: true }); void talk(); router.push("/assistant"); }, [set, talk, router]);

  // Back on this page later, the whole of it is the start button. Someone who cannot see it should not have to look for one.
  useEffect(() => {
    if (!spoken || first || live) return;
    const free = (e: Event) => !(e.target as Element | null)?.closest?.("a,button,input,select,textarea,label,summary,dialog");
    const click = (e: MouseEvent) => { if (free(e) && !getSelection()?.toString()) { e.stopPropagation(); start(); } };
    const key = (e: KeyboardEvent) => { if ((e.key === " " || e.key === "Enter") && free(e)) { e.preventDefault(); e.stopPropagation(); start(); } };
    addEventListener("click", click, true); addEventListener("keydown", key, true);
    return () => { removeEventListener("click", click, true); removeEventListener("keydown", key, true); };
  }, [spoken, first, live, start]);
  // Opening the app starts the conversation, every time. Coming back to this page from inside the app does not.
  useEffect(() => {
    if (arrived) return;
    arrived = true;
    if (!spoken) return;
    void talk();
    if (!intro) router.push("/assistant");
    // Only the way the page was first opened matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <AnimatePresence initial>{intro && <Intro onDone={done} />}</AnimatePresence>
      <main inert={intro} className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-5 sm:px-8">
        <header className="flex items-center justify-between gap-3"><Logo /><nav aria-label="Account"><Link href="/login" className="link inline-flex min-h-12 items-center">Sign in</Link></nav></header>
        <div className="grid flex-1 content-center gap-8 py-8">
          <div>
            <h1 className="max-w-[16ch] text-[clamp(2.4rem,1.5rem+4.6vw,4.75rem)] leading-[1.02] [font-stretch:80%]">Your Journey Begins With Your Voice.</h1>
            <p className="mt-5 max-w-[46ch] text-[1.2rem] text-soft">Book your bus ticket through a simple conversation. No complicated forms. No unnecessary steps.</p>
          </div>
          {spoken && <p className="max-w-[46ch] text-[1.25rem] font-semibold">{saying?.text ?? "Touch anywhere on this page, or press the space bar. The assistant speaks, then listens."}</p>}
          <Marquee />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button big onClick={start} className="sm:min-w-80"><Mic className="size-6" aria-hidden />Start My Journey</Button>
            <LinkButton big look="secondary" href="/search">Explore Without Voice</LinkButton>
          </div>
          {spoken && <VoicePrivacy className="max-w-[70ch]" />}
          <details className="card max-w-3xl px-5 [&[open]]:pb-5">
            <summary className="flex min-h-14 items-center gap-3 font-semibold"><Accessibility className="size-6 text-accent-ink" aria-hidden />Accessibility options</summary>
            <div className="pt-2"><AccessibilityOptions /></div>
          </details>
          <p className="text-soft"><Link href="/how-it-works" className="link">How it works</Link>{demo && " This is a demo. Buses, payments and messages are simulated."}</p>
        </div>
      </main>
    </>
  );
}

/** The languages on offer, drawn along the route. Reads as one plain sentence to a screen reader. */
function Marquee() {
  const names = LANGUAGES.filter((l) => l.builtIn);
  const calm = useCallback(() => 0, []);
  return (
    <div className="relative">
      <VoiceLine phase="greeting" level={calm} height={110} />
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[1.1rem] font-medium" aria-label="Languages">
        {names.map((l, i) => <motion.li key={l.code} lang={l.code} className={i % 2 ? "text-soft" : ""}>{l.native}</motion.li>)}
        <li className="text-soft">and 13 more</li>
      </ul>
    </div>
  );
}
