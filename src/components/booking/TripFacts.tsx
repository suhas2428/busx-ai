"use client";
import { Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { usePrefs } from "@/components/providers/prefs";
import { useJourney } from "@/components/providers/journey";
import { LanguageService } from "@/voice/LanguageService";
import { SpeechSynthesisService } from "@/voice/SpeechSynthesisService";
/** Answers from the booking, each with a button to hear it. */
export function TripFacts({ items }: { items: [string, string | null][] }) {
  const { prefs } = usePrefs(), { quiet, canSpeak } = useJourney();
  const [voice] = useState(() => new SpeechSynthesisService(new LanguageService()));
  useEffect(() => () => voice.stop(), [voice]);
  return <dl className="card divide-y divide-line px-5">{items.filter(([, a]) => a).map(([q, a]) => <div key={q} className="relative py-4 pr-14"><dt className="font-semibold">{q}</dt><dd className="mt-0.5 text-soft">{a}{canSpeak && <button type="button" aria-label={`Hear the answer: ${q}`} onClick={() => { quiet(); void voice.speak(a!, "en", { rate: prefs.speechRate, gender: prefs.voiceGender }); }} className="absolute top-2.5 right-0 grid size-12 place-items-center rounded-xl text-accent-ink hover:bg-tint"><Volume2 className="size-6" aria-hidden /></button>}</dd></div>)}</dl>;
}
