"use client";
import { Check, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { Heading, Notice } from "@/components/ui";
import { LANGUAGES, type LanguageCode } from "@/domain/languages";

/** Shows what each language can really do on this device, instead of promising the same for all. */
export function LanguagePicker() {
  const { langs, act, journey, open, busy } = useJourney(), { prefs, set } = usePrefs(), router = useRouter();
  const [ready, setReady] = useState(false), [msg, setMsg] = useState("");
  useEffect(() => { void langs.load().then(() => setReady(true)); }, [langs]);
  const now = prefs.language;
  async function choose(code: LanguageCode) {
    set({ language: code });
    if (!journey) await open({ language: code });
    const j = await act({ type: "setLanguage", code }, { stay: true });
    if (j) { setMsg(j.reply.text.split(/(?<=[.।])\s/)[0]); router.push("/assistant"); }
  }
  return (
    <div className="max-w-4xl">
      <Heading sub="You can change this at any time, even halfway through a booking. Just say the name of the language.">Which language would you prefer?</Heading>
      {msg && <Notice tone="ok" live className="mb-4">{msg}</Notice>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LANGUAGES.map((l) => {
          const listen = ready && langs.listen(l.code) !== null, speak = ready && langs.speak(l.code) !== null, p = ready ? langs.phrases(l.code) : null;
          return <li key={l.code}><button type="button" aria-disabled={busy} aria-pressed={now === l.code} onClick={() => { if (!busy) void choose(l.code); }} className="card flex min-h-24 w-full items-center gap-3 border-2 p-4 text-left hover:bg-raised aria-pressed:border-accent-ink">
            <span className="min-w-0 flex-1"><span lang={l.code} dir={l.dir} className="block text-[1.35rem] leading-snug font-bold">{l.native}</span><span className="text-soft">{l.name}{p === "english-only" && ". Replies in English for now"}</span></span>
            {ready && <span className="grid gap-1 text-soft"><span>{listen ? <Mic className="size-5 text-ok-ink" aria-hidden /> : <MicOff className="size-5" aria-hidden />}<span className="sr-only">{listen ? "Can listen. " : "Cannot listen, type instead. "}</span></span><span>{speak ? <Volume2 className="size-5 text-ok-ink" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}<span className="sr-only">{speak ? "Can speak." : "Answers in text."}</span></span></span>}
            {now === l.code && <Check className="size-6 text-accent-ink" aria-hidden />}
          </button></li>;
        })}
      </ul>
      <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-soft"><span className="inline-flex items-center gap-2"><Mic className="size-5 text-ok-ink" aria-hidden />Can listen here</span><span className="inline-flex items-center gap-2"><Volume2 className="size-5 text-ok-ink" aria-hidden />Can speak here</span><span className="inline-flex items-center gap-2"><MicOff className="size-5" aria-hidden />Type or tap instead</span></p>
    </div>
  );
}
