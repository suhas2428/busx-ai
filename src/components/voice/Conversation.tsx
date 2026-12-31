"use client";
import { Pause, Pencil, Play, RotateCcw, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useJourney } from "@/components/providers/journey";
import { usePrefs } from "@/components/providers/prefs";
import { Button, Notice } from "@/components/ui";
import { language } from "@/domain/languages";

/**
 * Reads each reply to screen readers. It lives in the root layout, because a live region must already be on the page
 * when its text changes. It is silent while the assistant speaks aloud, so nothing is heard twice.
 */
export function Announcer() {
  const { journey, canSpeak, lines, phase, notice } = useJourney();
  // An unchanged reply, as after "repeat", is only announced again if the text differs.
  const again = lines.length % 2 ? "\u00a0" : "";
  return (
    <>
      <div aria-live="polite" aria-atomic className="sr-only" lang={journey?.reply.textLang}>{!canSpeak && journey ? journey.reply.text + again : ""}</div>
      <div aria-live="polite" className="sr-only">{phase === "listening" ? "Listening" : phase === "processing" && !notice ? "Working on it" : ""}</div>
    </>
  );
}
/** The assistant's latest words. */
export function ReplyText({ className = "", clamp }: { className?: string; clamp?: boolean }) {
  const { journey } = useJourney();
  const lang = journey?.reply.textLang ?? "en";
  return <p lang={lang} dir={language(lang).dir} className={`${className} ${clamp && !className ? "max-h-24 overflow-y-auto" : ""}`} tabIndex={clamp && !className ? 0 : undefined}>{journey?.reply.text}</p>;
}
export function Suggestions() {
  const { journey, act, busy } = useJourney();
  if (!journey?.reply.chips.length) return null;
  return (
    <div role="group" aria-label="Quick answers" className="flex flex-wrap gap-2" lang={journey.reply.textLang}>
      {journey.reply.chips.map((c) => <button key={c.label} type="button" aria-disabled={busy} onClick={() => void act(c.action, { said: c.label })} className="min-h-12 rounded-full border-2 border-edge px-4 font-semibold hover:bg-tint disabled:opacity-55">{c.label}</button>)}
    </div>
  );
}
/** Typing works at every step, and is also where unclear speech is corrected. */
export function TypeBox({ autoFocus }: { autoFocus?: boolean }) {
  const { say, busy, draft, setDraft, journey } = useJourney();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null), [was, setWas] = useState<string | null>(null);
  if (draft !== was) { setWas(draft); if (draft !== null) setText(draft); }
  useEffect(() => { if (draft !== null) input.current?.focus(); }, [draft]);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!text.trim() || busy) return; void say(text); setText(""); }} className="w-full">
      {draft !== null && <p role="status" className="mb-2 font-medium text-warn-ink">I wasn't sure about this. Fix it if needed, then send it.</p>}
      <div className="flex gap-2">
        <input ref={input} value={text} onChange={(e) => { setText(e.target.value); if (draft !== null && !e.target.value) setDraft(null); }} aria-label="Type your answer" placeholder="Type your answer" autoFocus={autoFocus} autoComplete="off" enterKeyHint="send" lang={journey?.context.language} maxLength={500} className="field min-w-0 flex-1" />
        <button type="submit" disabled={!text.trim()} aria-disabled={busy} aria-label="Send" className="grid min-h-13 w-14 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent disabled:opacity-55"><SendHorizontal className="size-6" aria-hidden /></button>
      </div>
    </form>
  );
}
export function SpeechControls() {
  const { phase, paused, togglePause, replay, canSpeak, journey, act, busy } = useJourney();
  if (!journey) return null;
  const talking = phase === "speaking" || phase === "greeting";
  return (
    <div className="flex flex-wrap gap-1">
      {canSpeak && talking && <Button look="quiet" onClick={togglePause}>{paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}{paused ? "Resume" : "Pause"}</Button>}
      {canSpeak ? <Button look="quiet" onClick={replay}><RotateCcw className="size-5" aria-hidden />Say again</Button> : <Button look="quiet" aria-disabled={busy} onClick={() => void act({ type: "command", name: "repeat" })}><RotateCcw className="size-5" aria-hidden />Repeat</Button>}
    </div>
  );
}
/** What was heard, with a way to put it right. */
export function HeardText() {
  const { interim, lines, phase, setDraft, busy } = useJourney();
  if (interim) return <p className="text-[1.1rem]" aria-hidden><span className="text-soft">You: </span>{interim}</p>;
  const last = lines.findLast((l) => l.role === "user");
  if (!last || phase === "listening") return null;
  return <p className="flex flex-wrap items-center gap-x-2 text-soft"><span>You said: <span lang={last.lang} className="font-medium text-ink">{last.text}</span></span>{last.spoken && <button type="button" aria-disabled={busy} onClick={() => setDraft(last.text)} className="link inline-flex min-h-11 items-center gap-1"><Pencil className="size-4" aria-hidden />Correct this</button>}</p>;
}
export function Transcript({ className = "" }: { className?: string }) {
  const { lines, busy } = useJourney();
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [lines.length, busy]);
  return (
    <ol className={`flex flex-col gap-3 ${className}`} aria-label="Conversation so far">
      {lines.map((l) => (
        <li key={l.id} className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${l.role === "user" ? "self-end rounded-br-md bg-accent text-on-accent" : "self-start rounded-bl-md border border-line bg-panel"}`}>
          <span className="sr-only">{l.role === "user" ? "You: " : "Assistant: "}</span><span lang={l.lang} dir={language(l.lang).dir}>{l.text}</span>
        </li>
      ))}
      <li ref={end} aria-hidden />
    </ol>
  );
}
export function VoiceNotice() {
  const { notice } = useJourney();
  return notice ? <Notice tone="bad" live>{notice}</Notice> : null;
}
/** Asked before the browser's own prompt, so the passenger knows why and can say no. */
export function MicConsent() {
  const { consent, allowMic, langs, journey } = useJourney();
  const { prefs } = usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (consent === "asking") { if (!ref.current?.open) ref.current?.showModal(); } else ref.current?.close(); }, [consent]);
  const server = langs.listen(journey?.context.language ?? prefs.language ?? "en") === "server";
  return (
    <dialog ref={ref} aria-labelledby="mic-h" onCancel={() => allowMic(false)} className="card m-auto w-[min(28rem,calc(100vw-2rem))] p-6 text-ink backdrop:bg-black/70">
      <h2 id="mic-h">Use your microphone?</h2>
      <p className="mt-3">BUSX AI listens only while the microphone button shows Listening. It turns off after each answer.</p>
      <p className="mt-2 text-soft">{server ? `Your voice is turned into text by ${langs.provider}. BUSX AI does not keep the recording.` : "Your voice is turned into text by your browser's speech service, which may send the audio to the browser's maker. BUSX AI does not keep the recording."}</p>
      <div className="mt-5 grid gap-3"><Button onClick={() => allowMic(true)}>Allow and speak</Button><Button look="secondary" onClick={() => allowMic(false)}>I'll type instead</Button></div>
    </dialog>
  );
}
