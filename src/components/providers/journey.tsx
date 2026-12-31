"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ActionInput } from "@/conversation/context";
import type { LanguageCode } from "@/domain/languages";
import { api, messageOf } from "@/lib/api";
import { screenFor } from "@/lib/screens";
import type { Journey } from "@/server/conversation";
import { LanguageService } from "@/voice/LanguageService";
import { MicrophoneController } from "@/voice/MicrophoneController";
import { SpeechRecognitionService, type HearError } from "@/voice/SpeechRecognitionService";
import { SpeechSynthesisService } from "@/voice/SpeechSynthesisService";
import { VoiceFeedbackManager, type Phase } from "@/voice/VoiceFeedbackManager";
import { usePrefs } from "./prefs";

export interface Line { id: number; role: "user" | "assistant"; text: string; lang: LanguageCode; spoken?: boolean }
export interface PaymentResult { bookingId: string; orderId: string; paymentId: string; signature: string }
interface Ctx {
  journey: Journey | null; phase: Phase; lines: Line[]; interim: string; notice: string | null; busy: boolean; paused: boolean; micReady: boolean;
  /** Words heard but not sent yet, because they were unclear or the passenger wants to fix them. */
  draft: string | null; setDraft(t: string | null): void;
  open(o?: { greet?: boolean; language?: LanguageCode }): Promise<void>;
  act(a: ActionInput, o?: { said?: string; spoken?: boolean; stay?: boolean }): Promise<Journey | null>;
  say(text: string, spoken?: boolean, confidence?: number): Promise<void>;
  /** Starts listening, or stops whatever is happening. */
  mic(): void; replay(): void; togglePause(): void; quiet(): void; clearNotice(): void;
  consent: "needed" | "given" | "asking"; allowMic(yes: boolean): void;
  level(): number; canSpeak: boolean; canListen: boolean; langs: LanguageService;
  /** What the checkout returned, kept in memory until the server has checked it. */
  paid(): PaymentResult | null; setPaid(p: PaymentResult | null): void;
}
const C = createContext<Ctx | null>(null);
export const useJourney = () => useContext(C)!;

const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
const HEAR_HELP: Record<Exclude<HearError, "aborted">, string> = {
  denied: "The microphone is blocked for this site. Allow it in your browser's site settings, or type your answer.",
  missing: "No microphone was found. Connect one, or type your answer.",
  busy: "Another app is using the microphone. Close it and try again, or type your answer.",
  unsupported: "This browser cannot listen in the language you chose. Type your answer, or use the buttons.",
  silence: "I didn't hear anything. Tap the microphone and try again, or type your answer.",
  network: "Listening needs an internet connection. Check yours, or type your answer.",
  service: "The speech service is not answering. Type your answer, or try again in a moment.",
};

export function JourneyProvider({ children }: { children: React.ReactNode }) {
  const { prefs, set: setPrefs } = usePrefs();
  const router = useRouter(), path = usePathname();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [consent, setConsent] = useState<"needed" | "given" | "asking">("needed");
  // Zero until the page is live, so the server and the first browser render agree.
  const [voices, voicesChanged] = useState(0);
  const payment = useRef<PaymentResult | null>(null);
  const paid = useCallback(() => payment.current, []), setPaid = useCallback((p: PaymentResult | null) => { payment.current = p; }, []);
  const ids = useRef(0);

  const [v] = useState(() => {
    const mic = new MicrophoneController(), langs = new LanguageService();
    return { mic, langs, ears: new SpeechRecognitionService(mic), mouth: new SpeechSynthesisService(langs), feel: new VoiceFeedbackManager() };
  });
  // Callbacks that outlive a render read the newest values from here.
  const now = useRef({ prefs, path, journey, phase, consent, busy });
  useEffect(() => { now.current = { prefs, path, journey, phase, consent, busy }; });
  const lastSpoken = useRef(false);

  useEffect(() => {
    void v.langs.load().then(() => voicesChanged((n) => n + 1));
    void MicrophoneController.permission().then((p) => { if (p === "granted") setConsent("given"); });
    const on = () => voicesChanged((n) => n + 1);
    window.speechSynthesis?.addEventListener?.("voiceschanged", on);
    // Nothing keeps listening or talking once the page is hidden.
    const hide = () => { if (document.hidden) { v.ears.cancel(); v.mic.close(); } };
    document.addEventListener("visibilitychange", hide);
    return () => { window.speechSynthesis?.removeEventListener?.("voiceschanged", on); document.removeEventListener("visibilitychange", hide); v.mouth.stop(); v.ears.cancel(); v.mic.close(); };
  }, [v]);

  const resting = (j: Journey | null): Phase => (j?.context.pending || ["CONFIRM_ROUTE", "CONFIRM_DATE", "CONFIRM_POINTS", "SUMMARY"].includes(j?.reply.step ?? "") ? "confirm" : j?.reply.step === "DONE" ? "done" : "idle");
  const add = useCallback((role: Line["role"], text: string, lang: LanguageCode, spoken?: boolean) => setLines((l) => [...l.slice(-60), { id: ++ids.current, role, text, lang, spoken }]), []);

  const listenRef = useRef<() => Promise<void>>(async () => undefined);
  const speak = useCallback(async (j: Journey, as: Phase = "speaking") => {
    const p = now.current.prefs;
    if (p.textOnly || p.screenReader || !v.mouth.available(j.reply.textLang)) { setPhase(resting(j)); return; }
    setPhase(as);
    setPaused(false);
    const whole = await v.mouth.speak(j.reply.text, j.reply.textLang, { rate: p.speechRate, gender: p.voiceGender });
    if (!whole) { if (now.current.phase === as) setPhase(resting(j)); return; }
    setPhase(resting(j));
    // The conversation carries on by voice only when the passenger was already using their voice.
    const wantsReply = !["PAYMENT", "DONE"].includes(j.reply.step);
    if (now.current.prefs.handsFree && lastSpoken.current && wantsReply && now.current.consent === "given" && !document.hidden) await listenRef.current();
  }, [v]);

  const show = useCallback((j: Journey, stay = false) => {
    setJourney(j);
    now.current.journey = j;
    const at = now.current.path;
    if (stay || !(at === "/assistant" || at === "/search" || at.startsWith("/book"))) return;
    const to = screenFor(j.reply.step, j.context);
    if (j.reply.effect === "openTrips") router.push("/bookings");
    else if (j.reply.effect === "openTicket" && j.context.bookingId) router.push(`/ticket/${j.context.bookingId}`);
    else if (to && to !== at) router.push(to);
    // Earlier questions belong to the assistant.
    else if (!to && at.startsWith("/book")) router.push("/assistant");
  }, [router]);

  const send = useCallback(async (body: object, o: { stay?: boolean; greet?: boolean } = {}): Promise<Journey | null> => {
    if (now.current.busy) return null;
    now.current.busy = true;
    v.mouth.stop(); v.ears.cancel();
    setBusy(true); setNotice(null); setInterim(""); setDraft(null); setPhase("processing");
    try {
      const j = await api<Journey>("/api/voice/conversation", { body: { tz: TZ(), ...body } });
      setBusy(false); now.current.busy = false;
      if (j.context.languageSet && j.context.language !== now.current.prefs.language) setPrefs({ language: j.context.language });
      if (j.messages) setLines(j.messages.slice(0, -1).filter((m) => m.text !== "[Private details]").map((m) => ({ id: ++ids.current, role: m.role as Line["role"], text: m.text, lang: j.context.language })));
      add("assistant", j.reply.text, j.reply.textLang);
      show(j, o.stay);
      if (j.reply.step === "DONE" && now.current.phase !== "done") v.feel.success();
      return j;
    } catch (e) {
      setBusy(false); now.current.busy = false;
      setPhase("error"); setNotice(messageOf(e)); v.feel.error();
      return null;
    }
  }, [v, add, show, setPrefs]);

  const open = useCallback(async (o: { greet?: boolean; language?: LanguageCode } = {}) => {
    const j = await send({ greet: o.greet ?? false, language: o.language ?? now.current.prefs.language ?? undefined }, { stay: !now.current.path.startsWith("/book") });
    if (!j) return;
    // Browsers block sound until the page is used, so a resumed page stays quiet until then.
    if (navigator.userActivation?.hasBeenActive === false) setPhase(resting(j)); else void speak(j, o.greet ? "greeting" : "speaking");
  }, [send, speak]);

  const act = useCallback(async (a: ActionInput, o: { said?: string; spoken?: boolean; stay?: boolean } = {}) => {
    lastSpoken.current = o.spoken ?? false;
    if (o.said && !now.current.busy) add("user", o.said, now.current.journey?.context.language ?? "en", o.spoken);
    const j = await send({ action: a }, o);
    if (j) void speak(j);
    return j;
  }, [send, speak, add]);

  const say = useCallback(async (text: string, spoken = false, confidence?: number) => {
    const t = text.trim();
    if (t) await act({ type: "text", text: t.slice(0, 500), confidence }, { said: t, spoken });
  }, [act]);

  const listen = useCallback(async () => {
    const lang = now.current.journey?.context.languageSet ? now.current.journey.context.language : (now.current.prefs.language ?? "en");
    v.mouth.stop();
    setNotice(null); setInterim(""); setDraft(null); setPhase("listening");
    v.feel.listening();
    try {
      const h = await v.ears.listen(v.langs.listen(lang), lang, { interim: setInterim, speech: () => undefined, thinking: () => setPhase("processing") });
      v.mic.close();
      v.feel.heard();
      setConsent("given");
      setInterim("");
      // Unclear speech is shown first, so the passenger can fix it before it is used.
      if (h.confidence !== undefined && h.confidence < 0.5) { setDraft(h.text); setPhase("confirm"); return; }
      lastSpoken.current = true;
      await say(h.text, true, h.confidence);
    } catch (e) {
      v.mic.close();
      const code = ((e as { hear?: HearError }).hear ?? (e as { mic?: HearError }).mic ?? "service");
      setInterim("");
      if (code === "aborted") return;
      setPhase("error"); setNotice(HEAR_HELP[code]); v.feel.error();
    }
  }, [v, say]);
  useEffect(() => { listenRef.current = listen; }, [listen]);

  const quiet = useCallback(() => { v.mouth.stop(); v.ears.cancel(); v.mic.close(); setPaused(false); setInterim(""); if (["listening", "speaking", "greeting"].includes(now.current.phase)) setPhase(resting(now.current.journey)); }, [v]);
  const mic = useCallback(() => {
    if (now.current.busy) return;
    if (now.current.phase === "listening") return quiet();
    if (now.current.consent !== "given") { v.mouth.stop(); setPhase(resting(now.current.journey)); setConsent("asking"); return; }
    void listen();
  }, [listen, quiet, v]);
  const allowMic = useCallback((yes: boolean) => { setConsent(yes ? "given" : "needed"); if (yes) void listen(); }, [listen]);
  const replay = useCallback(() => { lastSpoken.current = false; if (now.current.journey) void speak(now.current.journey); }, [speak]);
  const togglePause = useCallback(() => setPaused((p) => { if (p) v.mouth.resume(); else v.mouth.pause(); return !p; }), [v]);
  const level = useCallback(() => v.mic.level(), [v]);
  const clearNotice = useCallback(() => { setNotice(null); setPhase(resting(now.current.journey)); }, []);

  const lang = journey?.context.language ?? prefs.language ?? "en";
  const canSpeak = voices > 0 && !prefs.textOnly && !prefs.screenReader && v.mouth.available(journey?.reply.textLang ?? lang);
  const canListen = voices > 0 && !prefs.textOnly && v.langs.listen(lang) !== null;
  const value = useMemo<Ctx>(() => ({
    journey, phase, lines, interim, notice, busy, paused, micReady: consent === "given", draft, setDraft, open, act, say, mic, replay, togglePause, quiet, clearNotice, consent, allowMic, level, canSpeak, canListen, langs: v.langs, paid, setPaid,
  }), [journey, phase, lines, interim, notice, busy, paused, consent, draft, open, act, say, mic, replay, togglePause, quiet, clearNotice, allowMic, level, canSpeak, canListen, v, paid, setPaid]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
