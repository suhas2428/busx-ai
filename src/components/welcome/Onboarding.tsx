"use client";
import { Heading, LinkButton, Notice } from "@/components/ui";
import { useJourney } from "@/components/providers/journey";

const STEPS = [
  ["Say where you want to go", "“I want to go from Chennai to Bengaluru tomorrow evening.” You can give everything at once, or answer one question at a time."],
  ["Choose a bus and a seat", "The assistant reads out two buses at a time. You can also see them all on screen, and pick a seat by its number."],
  ["Check, then pay", "You hear and see the full summary first. Nothing is charged until you say “pay now” or press Pay yourself."],
];
export function Onboarding() {
  const { canListen, canSpeak } = useJourney();
  return (
    <div className="max-w-3xl">
      <Heading sub="Speak, type or tap. You can switch between them at any point, and nothing you have already said is lost.">How it works</Heading>
      <ol className="grid gap-6">{STEPS.map(([t, d], i) => <li key={t} className="flex gap-4"><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border-[3px] border-accent-ink font-bold">{i + 1}</span><div><h2>{t}</h2><p className="mt-1 text-soft">{d}</p></div></li>)}</ol>
      <section className="mt-8"><h2 className="mb-3">Talking and listening</h2><p className="text-soft">Open the app and the assistant speaks, plays a short tone, and listens. You never need to press anything. The first time, your browser itself asks once about the microphone: choose Allow. Touch anywhere to answer before it has finished. Say “repeat”, “go back”, “slower”, “where am I” or “start over” whenever you need to, and “stop listening” to turn the microphone off.</p><p className="mt-3 text-soft">Add BUSX AI to your home screen from the browser menu. Browsers hold back sound from a web page until it is touched, but let an installed app speak as soon as it opens.</p></section>
      <div className="mt-5 grid gap-3">
        <Notice tone={canListen ? "ok" : "info"}>{canListen ? "This browser can listen to you in the language you chose." : "This browser cannot listen in your language, so you can type or tap instead. Chrome and Edge support voice."}</Notice>
        <Notice tone={canSpeak ? "ok" : "info"}>{canSpeak ? "This device can speak to you in the language you chose." : "The assistant will answer in text on this device."}</Notice>
      </div>
      <div className="mt-7 flex flex-wrap gap-3"><LinkButton big href="/assistant">Start My Journey</LinkButton><LinkButton big look="secondary" href="/settings">Accessibility and voice settings</LinkButton></div>
    </div>
  );
}
