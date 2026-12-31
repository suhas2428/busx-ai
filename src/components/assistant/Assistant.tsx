"use client";
import { Keyboard, Mic } from "lucide-react";
import { useEffect, useRef } from "react";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { Button, Loading, LinkButton } from "@/components/ui";
import { HeardText, ReplyText, SpeechControls, Suggestions, Transcript, TypeBox, VoiceNotice, VoicePrivacy } from "@/components/voice/Conversation";
import { MicButton, PhaseText } from "@/components/voice/MicButton";
import { VoiceLine } from "@/components/voice/VoiceLine";
import { cityName } from "@/domain/cities";
import { screenFor } from "@/lib/screens";
import { SoFar } from "./SoFar";

export function Assistant() {
  const { journey, open, start, busy, phase, level, notice, saying, canListen } = useJourney();
  const { prefs, set } = usePrefs();
  const text = prefs.textOnly;

  useEffect(() => {
    // The assistant speaks first. If the browser wants a touch before any sound, the first touch anywhere starts it.
    if (journey || busy || saying) return;
    if (text || prefs.screenReader) void open({ greet: true }); else void start();
    // Runs once: later changes come from the conversation itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a typed answer the page can be scrolled past the reply. Bring it back into view.
  const words = useRef<HTMLDivElement>(null), said = journey?.reply;
  useEffect(() => { words.current?.scrollIntoView({ block: "nearest" }); }, [said]);

  if (!journey) {
    return (
      <div className="grid min-h-[60dvh] place-content-center justify-items-center gap-5 text-center">
        <h1>Where shall we go?</h1>
        {notice ? <><p role="alert">{notice}</p><Button onClick={() => void open({ greet: true })}>Try again</Button></> : busy ? <Loading label="Starting your assistant" /> : <>
          <p className="max-w-[40ch] text-[1.2rem]">{saying?.text ?? "Touch anywhere on the screen to start talking."}</p>
          <Button big onClick={() => void start()}><Mic className="size-6" aria-hidden />Start talking</Button>
          <VoicePrivacy className="max-w-[52ch]" />
        </>}
      </div>
    );
  }
  const { context: c, reply } = journey;
  const next = screenFor(reply.step, c);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:gap-10">
      <div className="flex min-w-0 flex-col gap-5">
        <h1 className="sr-only">Assistant</h1>
        <div role="group" aria-label="How to talk to the assistant" className="flex w-fit gap-1 rounded-2xl bg-raised p-1">
          {[{ on: !text, Icon: Mic, label: "Voice", v: false }, { on: text, Icon: Keyboard, label: "Text", v: true }].map((m) => <button key={m.label} type="button" aria-pressed={m.on} onClick={() => set({ textOnly: m.v })} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold aria-pressed:bg-panel aria-pressed:text-accent-ink aria-pressed:shadow-card"><m.Icon className="size-5" aria-hidden />{m.label}</button>)}
        </div>

        {text ? <Transcript className="min-h-40" /> : (
          <>
            <div className="relative my-1 grid place-items-center">
              <div className="absolute inset-x-0"><VoiceLine phase={phase} level={level} height={132} gap={78} /></div>
              <MicButton />
              {c.source && <span className="absolute bottom-0 left-0 max-w-[32%] font-bold">{cityName(c.source)}</span>}
              {c.destination && <span className="absolute right-0 bottom-0 max-w-[32%] text-right font-bold">{cityName(c.destination)}</span>}
            </div>
            <div ref={words} className="grid scroll-mt-24 scroll-mb-24 gap-5 lg:scroll-mt-80">
            <PhaseText className="text-center" />
            <ReplyText className="mx-auto max-w-[40ch] text-center text-[1.35rem] leading-snug font-medium sm:text-[1.6rem]" />
            </div>
          </>
        )}
        <VoiceNotice />
        {!text && <HeardText />}
        <Suggestions />
        <TypeBox />
        <div className="flex flex-wrap items-center justify-between gap-2"><SpeechControls />{next && <LinkButton href={next}>Continue booking</LinkButton>}</div>
        {!text && !canListen && <p className="text-soft">Voice input is not available in this browser for your language. Typing and buttons do everything voice can.</p>}
      </div>
      <SoFar />
    </div>
  );
}
