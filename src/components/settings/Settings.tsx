"use client";
import { Volume2 } from "lucide-react";
import { useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { Button, Choices, Heading, LinkButton, Notice, Switch } from "@/components/ui";
import { say } from "@/conversation/phrases";
import { language } from "@/domain/languages";
import { SpeechSynthesisService } from "@/voice/SpeechSynthesisService";
import { AccessibilityOptions } from "./AccessibilityOptions";

export function Settings() {
  const { prefs: p, set } = usePrefs(), { langs, quiet } = useJourney();
  const [voice] = useState(() => new SpeechSynthesisService(langs)), [msg, setMsg] = useState("");
  const l = language(p.language ?? "en");
  async function test() {
    quiet(); setMsg("");
    const code = langs.speak(l.code) && l.builtIn ? l.code : "en";
    if (!voice.available(code)) { setMsg("This device has no voice for your language. Replies will be shown as text."); return; }
    await voice.speak(say(code, "askFrom"), code, { rate: p.speechRate, gender: p.voiceGender });
  }
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="-mb-6"><Heading sub="Changes apply straight away and are remembered on this device.">Accessibility and voice</Heading></div>
      <section className="card p-5"><h2 className="mb-4">Seeing, reading and moving</h2><AccessibilityOptions /></section>
      <section className="card grid gap-5 p-5"><h2>The assistant's voice</h2>
        <Choices legend="Voice" value={p.voiceGender} onChange={(voiceGender) => set({ voiceGender })} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
        <p className="-mt-2 text-soft">Used where your device or the voice service offers both.</p>
        <Switch label="Listen again after each reply" hint="Once you have allowed the microphone, you can answer without pressing it each time." checked={p.handsFree} onChange={(handsFree) => set({ handsFree })} />
        <div className="flex flex-wrap items-center gap-3"><Button look="secondary" onClick={test}><Volume2 className="size-5" aria-hidden />Hear the voice</Button><LinkButton look="quiet" href="/language">Language: {l.name}</LinkButton></div>
        {msg && <Notice live>{msg}</Notice>}
      </section>
    </div>
  );
}
