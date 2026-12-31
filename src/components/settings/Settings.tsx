"use client";
import { Volume2 } from "lucide-react";
import { useState } from "react";
import { rankVoices } from "@/voice/speakable";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { Button, Choices, Field, Heading, LinkButton, Notice, Switch } from "@/components/ui";
import { say } from "@/conversation/phrases";
import { language } from "@/domain/languages";
import { SpeechSynthesisService } from "@/voice/SpeechSynthesisService";
import { AccessibilityOptions } from "./AccessibilityOptions";

export function Settings() {
  const { prefs: p, set } = usePrefs(), { langs, quiet, canSpeak } = useJourney();
  const [voice] = useState(() => new SpeechSynthesisService(langs)), [msg, setMsg] = useState("");
  const l = language(p.language ?? "en");
  // Voices are known only in the browser, once they have loaded.
  const device = canSpeak && langs.speak(l.code) === "browser" ? rankVoices(langs.voices(l.code), l.locale, p.voiceGender) : [];
  async function test() {
    quiet(); setMsg("");
    const code = langs.speak(l.code) && l.builtIn ? l.code : "en";
    if (!voice.available(code)) { setMsg("This device has no voice for your language. Replies will be shown as text."); return; }
    await voice.speak(say(code, "askFrom"), code, { rate: p.speechRate, gender: p.voiceGender, voice: p.voiceName });
  }
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="-mb-6"><Heading sub="Changes apply straight away and are remembered on this device.">Accessibility and voice</Heading></div>
      <section className="card p-5"><h2 className="mb-4">Seeing, reading and moving</h2><AccessibilityOptions /></section>
      <section className="card grid gap-5 p-5"><h2>The assistant's voice</h2>
        <Choices legend="Voice" value={p.voiceGender} onChange={(voiceGender) => set({ voiceGender })} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
        <p className="-mt-2 text-soft">Used where your device or the voice service offers both.</p>
        <Switch label="Listen by itself" hint="After each reply the assistant listens straight away. Turn this off to press the microphone each time." checked={p.handsFree} onChange={(handsFree) => set({ handsFree })} />
        {device.length > 1 && <Field label="Which voice" hint="If words sound wrong, try another one.">{(x) => <select {...x} value={device.some((d) => d.name === p.voiceName) ? p.voiceName : ""} onChange={(e) => set({ voiceName: e.target.value })}><option value="">Clearest available</option>{device.map((d) => <option key={d.name + d.lang} value={d.name}>{d.name}</option>)}</select>}</Field>}
        <div className="flex flex-wrap items-center gap-3"><Button look="secondary" onClick={test}><Volume2 className="size-5" aria-hidden />Hear the voice</Button><LinkButton look="quiet" href="/language">Language: {l.name}</LinkButton></div>
        {msg && <Notice live>{msg}</Notice>}
      </section>
    </div>
  );
}
