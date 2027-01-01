"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ActionInput } from "@/conversation/context";
import { spokenDigits } from "@/conversation/nlu/rules";
import { say as phrase } from "@/conversation/phrases";
import { language, type LanguageCode } from "@/domain/languages";
import { api, messageOf } from "@/lib/api";
import { screenFor } from "@/lib/screens";
import type { Journey } from "@/server/conversation";
import { LanguageService } from "@/voice/LanguageService";
import { MicrophoneController, type MicError } from "@/voice/MicrophoneController";
import { SpeechRecognitionService, type HearError } from "@/voice/SpeechRecognitionService";
import { SpeechSynthesisService } from "@/voice/SpeechSynthesisService";
import { lastQuestion } from "@/voice/speakable";
import { VoiceFeedbackManager, type Phase } from "@/voice/VoiceFeedbackManager";
import { usePrefs } from "./prefs";

export interface Line { id: number; role: "user" | "assistant"; text: string; lang: LanguageCode; spoken?: boolean }
export interface PaymentResult { bookingId: string; orderId: string; paymentId: string; signature: string }
interface Ctx {
  journey: Journey | null; phase: Phase; lines: Line[]; interim: string; notice: string | null; busy: boolean; paused: boolean;
  /** The hands-free conversation is on: it listens by itself after every reply. */
  live: boolean;
  /** Words being spoken that are not in the reply on screen. The screen shows them instead, so eyes and ears always get the same. */
  saying: { text: string; lang: LanguageCode } | null;
  /** Words the passenger wants to fix by typing. */
  draft: string | null; setDraft(t: string | null): void;
  open(o?: { greet?: boolean; language?: LanguageCode }): Promise<void>;
  act(a: ActionInput, o?: { said?: string; spoken?: boolean; stay?: boolean }): Promise<Journey | null>;
  say(text: string): Promise<void>;
  /** Begins the hands-free conversation. It speaks at once, while the browser asks for the microphone if it has to. */
  start(): Promise<void>;
  /** Speaks something that happened outside the conversation, then listens again. */
  tell(key: string, english?: string, listenAfter?: boolean): Promise<void>;
  /** True once after the passenger said "pay now" aloud. Never true for a tap or a reloaded page. */
  takeApproval(): boolean;
  /** Starts listening, or stops whatever is happening. */
  mic(): void; replay(): void; togglePause(): void; quiet(): void; clearNotice(): void;
  level(): number; canSpeak: boolean; canListen: boolean; langs: LanguageService;
  /** What the checkout returned, kept in memory until the server has checked it. */
  paid(): PaymentResult | null; setPaid(p: PaymentResult | null): void;
}
const C = createContext<Ctx | null>(null);
export const useJourney = () => useContext(C)!;

const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
const HEAR_HELP: Partial<Record<HearError, string>> = { denied: "micBlocked", missing: "micMissing", unsupported: "micMissing", busy: "micBusy", network: "noNet", service: "noNet" };
/** The microphone is only ever open on screens that show the assistant and its Listening state. */
const talks = (path: string) => path === "/" || path === "/assistant" || path.startsWith("/book/");
const CONTROLS = "a,button,input,select,textarea,label,summary,dialog,[contenteditable]";
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Long quiet spells end the listening, for privacy and battery. */
const NUDGE_MS = 20_000, SLEEP_MS = 180_000;

export function JourneyProvider({ children }: { children: React.ReactNode }) {
  const { prefs, set: setPrefs } = usePrefs();
  const router = useRouter(), path = usePathname();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [saying, setSaying] = useState<{ text: string; lang: LanguageCode } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [live, setLiveState] = useState(false);
  // Zero until the page is live, so the server and the first browser render agree.
  const [voices, voicesChanged] = useState(0);
  const payment = useRef<PaymentResult | null>(null);
  const paid = useCallback(() => payment.current, []), setPaid = useCallback((p: PaymentResult | null) => { payment.current = p; }, []);
  const ids = useRef(0);

  const [v] = useState(() => {
    const mic = new MicrophoneController(), langs = new LanguageService();
    return { mic, door: new MicrophoneController(), langs, ears: new SpeechRecognitionService(mic), mouth: new SpeechSynthesisService(langs), feel: new VoiceFeedbackManager() };
  });
  // Callbacks that outlive a render read the newest values from here.
  const now = useRef({ prefs, path, journey, phase, busy, live: false });
  useEffect(() => { Object.assign(now.current, { prefs, path, journey, phase, busy }); });
  /** Every new thing said, heard or tapped takes a turn. Work belonging to an older turn stops by itself. */
  const turn = useRef(0);
  const allowed = useRef(false), approval = useRef(false), asleep = useRef(false), starting = useRef(false);
  /** The browser's own microphone question, while it is still open. */
  const asking = useRef<Promise<MicError | null> | null>(null), refusal = useRef<MicError | null>(null);
  /** Why the last request failed, in the words on the screen. */
  const problem = useRef("");
  /** What to do at the first touch, when the browser would not allow sound before one. */
  const waiting = useRef<(() => void) | null>(null);
  const setLive = useCallback((on: boolean) => { now.current.live = on; setLiveState(on); if (on) asleep.current = false; }, []);

  const lang = useCallback((): LanguageCode => (now.current.journey?.context.languageSet ? now.current.journey.context.language : (now.current.prefs.language ?? "en")), []);
  const resting = (j: Journey | null): Phase => (j?.context.pending || ["CONFIRM_ROUTE", "CONFIRM_DATE", "CONFIRM_POINTS", "SUMMARY"].includes(j?.reply.step ?? "") ? "confirm" : j?.reply.step === "DONE" ? "done" : "idle");
  const add = useCallback((role: Line["role"], text: string, code: LanguageCode, spoken?: boolean) => setLines((l) => [...l.slice(-60), { id: ++ids.current, role, text, lang: code, spoken }]), []);
  const hush = useCallback(() => { turn.current++; v.mouth.stop(); v.ears.cancel(); v.mic.close(); setPaused(false); setInterim(""); setSaying(null); }, [v]);
  const voiceOn = () => !now.current.prefs.textOnly && !now.current.prefs.screenReader;

  // Set once everything below exists, for callbacks that need one defined later.
  const afterRef = useRef<() => void>(() => undefined), startRef = useRef<() => Promise<void>>(async () => undefined), openRef = useRef<(o: { greet?: boolean; language?: LanguageCode }) => Promise<void>>(async () => undefined);
  const utterRef = useRef<(text: string, code: LanguageCode, as?: Phase) => Promise<boolean>>(async () => false);
  /** Speaks and reports whether this turn may go on. */
  const utter = useCallback(async (text: string, code: LanguageCode, as: Phase = "speaking"): Promise<boolean> => {
    const me = turn.current, p = now.current.prefs;
    if (!voiceOn()) return true;
    // Whatever is heard is what is shown.
    const show = (line: string, use: LanguageCode) => setSaying(now.current.journey?.reply.text.includes(line) ? null : { text: line, lang: use });
    let tick: ReturnType<typeof setInterval> | undefined;
    const aloud = async (line: string, use: LanguageCode) => {
      show(line, use); setPaused(false); setPhase("processing");
      tick = setInterval(() => { if (now.current.live) v.feel.thinking(); }, 1600);
      const r = await v.mouth.speak(line, use, { rate: p.speechRate, gender: p.voiceGender, voice: p.voiceName, started: () => { clearInterval(tick); if (me === turn.current) setPhase(as); } });
      clearInterval(tick);
      return r;
    };
    let r = v.mouth.available(code) ? await aloud(text, code) : "failed";
    // Nothing at all can speak this language. Silence would leave a blind passenger with nothing, so English explains it.
    if (r === "failed" && me === turn.current && now.current.live && code !== "en" && v.mouth.available("en")) r = await aloud(`This device has no voice for ${language(code).name}. Say, speak in English, to change the language.`, "en");
    if (me !== turn.current) return false;
    setSaying(null);
    if (r === "blocked") {
      // An open microphone lets some browsers play sound without a touch. If even that did not help, it is let go.
      if (!asking.current) v.door.close();
      setPhase(resting(now.current.journey));
      waiting.current = () => { turn.current++; void utterRef.current(text, code, as).then((ok) => { if (ok) afterRef.current(); }); };
      return false;
    }
    return true;
  }, [v]);
  useEffect(() => { utterRef.current = utter; }, [utter]);
  /** Says one of the assistant's own phrases in the passenger's language, and shows it. */
  const aside = useCallback(async (key: string, english?: string, as?: Phase) => {
    const code = lang(), text = english ?? phrase(code, key);
    return utter(text, english ? "en" : language(code).builtIn ? code : "en", as);
  }, [lang, utter]);

  const sayRef = useRef<(h: { text: string; guesses?: string[]; confidence?: number }) => Promise<void>>(async () => undefined);
  const sleep = useCallback(async (spoken: boolean) => {
    setLive(false); asleep.current = true;
    hush(); v.door.close();
    if (spoken) await aside("asleep");
    if (!now.current.live) setPhase(resting(now.current.journey));
  }, [v, aside, hush, setLive]);

  /** Listens until something is heard. Quiet, noise and lost connections do not end it: the passenger never has to find a button. */
  const listen = useCallback(async () => {
    const me = ++turn.current, mine = () => me === turn.current;
    const code = lang(), expect = now.current.journey?.reply.expect;
    v.mouth.stop(); v.door.close(); setInterim(""); setDraft(null); setSaying(null);
    let quiet = 0, nudges = 0, troubles = 0, digits = "";
    const tone = async () => { v.feel.listening(); setPhase("listening"); /* The tone itself must not be heard as speech. */ await pause(180); };
    let refused = refusal.current;
    if (asking.current) {
      setPhase("allow");
      // The question on the screen is easy to miss without seeing it. After a while it is mentioned, once.
      const stuck = setTimeout(() => { if (mine() && asking.current) void aside("micIntro").then((ok) => { if (ok && mine() && asking.current) setPhase("allow"); }); }, 6000);
      refused = await asking.current;
      clearTimeout(stuck);
      if (!mine()) return;
      v.mouth.stop();
    }
    if (!refused) await tone();
    while (mine()) {
      const t0 = performance.now();
      try {
        if (refused) throw Object.assign(new Error(refused), { mic: refused });
        setPhase("listening");
        const h = await v.ears.listen(v.langs.listen(code), code, { interim: (t) => { if (mine()) { setInterim(t); setNotice(null); } }, thinking: () => { if (mine()) setPhase("processing"); } }, digits || expect === "digits" ? 1800 : expect === "name" ? 1300 : 900, !now.current.journey?.context.languageSet, now.current.journey?.reply.step);
        if (!mine()) return;
        v.mic.close(); setInterim(""); setNotice(null);
        if (expect === "digits") {
          // People give a phone number in groups, with pauses. Keep the groups until there are ten digits.
          const more = h.guesses.map((g) => spokenDigits(g, code)).reduce((a, b) => (b.length > a.length ? b : a), "");
          if (more && (digits + more).length < 10) { digits += more; v.feel.heard(); setInterim(digits.split("").join(" ")); continue; }
          if (more && digits) return void (await sayRef.current({ text: digits + more }));
        }
        v.feel.heard();
        return void (await sayRef.current(h));
      } catch (e) {
        v.mic.close();
        if (!mine()) return;
        const why = (e as { hear?: HearError }).hear ?? (e as { mic?: HearError }).mic ?? "service";
        if (why === "aborted") return;
        const spent = performance.now() - t0;
        if (why === "silence") {
          if (digits) return void (await sayRef.current({ text: digits }));
          if (!now.current.live) { setPhase(resting(now.current.journey)); return; }
          quiet += spent;
          // Some browsers give up at once. Without a breath this would spin.
          if (spent < 1000) await pause(600);
          if (!mine()) return;
          if (quiet > SLEEP_MS) return void (await sleep(true));
          const j = now.current.journey;
          if (quiet > NUDGE_MS * (nudges + 1) && nudges < 2 && j && j.reply.step !== "DONE") {
            nudges++;
            if (!(await aside("stillHere")) || !(await utter(lastQuestion(j.reply.text), j.reply.textLang)) || !mine()) return;
            await tone();
          }
          continue;
        }
        if (why === "service" && v.langs.listen(code) === "server") {
          // The online listener failed. If the browser can listen too, it takes over from the next answer.
          v.langs.failed("listen");
          if (v.langs.listen(code) === "browser") { if (!(await aside("sorry")) || !mine()) return; await tone(); continue; }
        }
        const key = HEAR_HELP[why] ?? "noNet";
        setNotice(phrase(code, key)); setPhase("error"); v.feel.error();
        const lasting = ["denied", "missing", "unsupported"].includes(why);
        if (lasting) { allowed.current = false; setLive(false); asleep.current = why === "denied"; }
        // Said once, not at every attempt.
        if (troubles++ === 0 && !(await utter(phrase(code, key), language(code).builtIn ? code : "en", "error"))) return;
        if (!mine()) return;
        setPhase("error");
        if (lasting || !now.current.live) return;
        if (troubles > 8) return void (await sleep(true));
        await pause(Math.min(8000, 1500 * troubles));
      }
    }
  }, [v, lang, aside, utter, sleep, setLive]);

  /** What follows anything the assistant says: it listens, if the conversation is on and its screen is showing. */
  const after = useCallback(() => {
    setPhase(resting(now.current.journey));
    if (now.current.live && voiceOn() && talks(now.current.path) && now.current.journey && !document.hidden && !now.current.busy) void listen();
  }, [listen]);
  useEffect(() => { afterRef.current = after; }, [after]);

  const speak = useCallback(async (j: Journey, as: Phase = "speaking") => {
    turn.current++;
    setSaying(null);
    if (await utter(j.reply.text, j.reply.textLang, as)) {
      if (j.reply.effect === "pause") return void sleep(false);
      after();
    }
  }, [utter, after, sleep]);

  const show = useCallback((j: Journey, stay = false) => {
    setJourney(j);
    now.current.journey = j;
    const at = now.current.path;
    if (stay || !(at === "/" || at === "/assistant" || at.startsWith("/book"))) return;
    const to = screenFor(j.reply.step, j.context);
    // These screens have no assistant. In a spoken conversation the reply has already said what is on them.
    if (j.reply.effect === "openTrips") { if (!now.current.live) router.push("/bookings"); }
    else if (j.reply.effect === "openTicket" && j.context.bookingId) { if (!now.current.live) router.push(`/ticket/${j.context.bookingId}`); }
    else if (to && to !== at) router.push(to);
    // Earlier questions are the boxes on the home page.
    else if (!to && at.startsWith("/book")) router.push("/");
  }, [router]);

  const send = useCallback(async (body: object, o: { stay?: boolean; greet?: boolean } = {}): Promise<Journey | null> => {
    if (now.current.busy) return null;
    now.current.busy = true;
    hush();
    waiting.current = null;
    setBusy(true); setNotice(null); setDraft(null); setPhase("processing");
    const tick = setInterval(() => { if (now.current.live) v.feel.thinking(); }, 1600);
    try {
      const j = await api<Journey>("/api/voice/conversation", { body: { tz: TZ(), ...body } });
      setBusy(false); now.current.busy = false;
      if (j.context.languageSet && j.context.language !== now.current.prefs.language) setPrefs({ language: j.context.language });
      if (j.reply.effect === "slower" || j.reply.effect === "faster") {
        const speechRate = Math.min(2, Math.max(0.5, now.current.prefs.speechRate + (j.reply.effect === "faster" ? 0.2 : -0.2)));
        now.current.prefs = { ...now.current.prefs, speechRate };
        setPrefs({ speechRate });
      }
      if (j.messages) setLines(j.messages.slice(0, -1).filter((m) => m.text !== "[Private details]").map((m) => ({ id: ++ids.current, role: m.role as Line["role"], text: m.text, lang: j.context.language })));
      if (j.reply.heard) setLines((l) => { const i = l.findLastIndex((x) => x.role === "user"); return i < 0 ? l : l.with(i, { ...l[i], text: j.reply.heard! }); });
      add("assistant", j.reply.text, j.reply.textLang);
      const finished = j.reply.step === "DONE" && now.current.journey?.reply.step !== "DONE";
      show(j, o.stay);
      if (finished) v.feel.success();
      return j;
    } catch (e) {
      setBusy(false); now.current.busy = false;
      problem.current = messageOf(e);
      setPhase("error"); setNotice(problem.current); v.feel.error();
      return null;
    } finally { clearInterval(tick); }
  }, [v, add, show, setPrefs, hush]);

  const open = useCallback(async (o: { greet?: boolean; language?: LanguageCode } = {}) => {
    const j = await send({ greet: o.greet ?? false, language: o.language ?? now.current.prefs.language ?? undefined }, { stay: !now.current.path.startsWith("/book") });
    if (!j) { if (now.current.live) { await utter(`${problem.current} Touch the screen to try again.`, "en", "error"); waiting.current = () => void openRef.current(o); } return; }
    // After a reload the conversation picks itself up again, if the passenger had it on.
    await v.langs.ready();
    if (allowed.current && now.current.prefs.voiceStarted && now.current.prefs.handsFree) setLive(true);
    void speak(j, o.greet ? "greeting" : "speaking");
  }, [v, send, speak, utter, setLive]);

  useEffect(() => { openRef.current = open; }, [open]);

  const act = useCallback(async (a: ActionInput, o: { said?: string; spoken?: boolean; stay?: boolean } = {}) => {
    if (o.said && !now.current.busy) add("user", o.said, now.current.journey?.context.language ?? "en", o.spoken);
    const was = now.current.busy, j = await send({ action: a }, o);
    if (j) {
      approval.current = Boolean(o.spoken) && j.reply.effect === "openCheckout";
      // The payment screen speaks next, once it has started the payment that was approved aloud.
      if (!approval.current) void speak(j);
    } else if (!was && now.current.live) {
      if (await utter(problem.current, "en", "error") && !refusal.current) after();
    }
    return j;
  }, [send, speak, add, utter, after]);

  const say = useCallback(async (text: string) => {
    const t = text.trim();
    if (t) await act({ type: "text", text: t.slice(0, 500) }, { said: t });
  }, [act]);
  useEffect(() => {
    sayRef.current = async (h) => { await act({ type: "text", text: h.text.slice(0, 500), guesses: h.guesses?.slice(0, 5).map((g) => g.slice(0, 500)), confidence: h.confidence, spoken: true }, { said: h.text, spoken: true }); };
  }, [act]);

  /** Opens the microphone. The first time, the browser puts its own question to the passenger. */
  const request = useCallback(() => {
    if (allowed.current || asking.current) return;
    refusal.current = null;
    asking.current = (async () => {
      // Nothing is held open once the page has been touched: sound is free by then.
      const touched = navigator.userActivation?.hasBeenActive ?? false, problem = await v.door.ask();
      if (touched || problem) v.door.close();
      return problem;
    })();
    void asking.current.then((problem) => {
      asking.current = null; refusal.current = problem;
      allowed.current = !problem;
      if (problem) return;
      setPrefs({ voiceStarted: true });
      // Safari and Firefox let a page speak as soon as it has the microphone, so the greeting is tried again.
      const f = waiting.current;
      if (f) { waiting.current = null; f(); } else if (!now.current.live) v.door.close();
    });
  }, [v, setPrefs]);

  const start = useCallback(async () => {
    if (now.current.busy || starting.current) return;
    starting.current = true;
    hush(); setNotice(null); waiting.current = null;
    await v.langs.ready();
    starting.current = false;
    if (voiceOn()) {
      setLive(now.current.prefs.handsFree);
      if (v.langs.listen(lang())) request();
    }
    // After "stop listening" the last reply was a goodbye, so the open question is asked instead.
    if (now.current.journey?.reply.effect === "pause") await act({ type: "command", name: "refresh" });
    else if (now.current.journey) void speak(now.current.journey); else await open({ greet: true });
  }, [v, lang, hush, open, act, speak, setLive, request]);
  useEffect(() => { startRef.current = start; }, [start]);

  const quiet = useCallback(() => { hush(); if (["listening", "speaking", "greeting"].includes(now.current.phase)) setPhase(resting(now.current.journey)); }, [hush]);
  const mic = useCallback(() => {
    if (now.current.busy) return;
    if (now.current.phase === "listening") return void sleep(false);
    // With hands-free off, or a screen reader speaking, each press hears one answer.
    if (allowed.current && now.current.journey) { if (now.current.prefs.handsFree && voiceOn()) setLive(true); return void listen(); }
    if (!voiceOn() && now.current.journey) return void MicrophoneController.ask().then((p) => { if (p) { setNotice(phrase(lang(), HEAR_HELP[p] ?? "micMissing")); setPhase("error"); } else { allowed.current = true; refusal.current = null; void listen(); } });
    void start();
  }, [listen, sleep, start, setLive, lang]);
  const replay = useCallback(() => { hush(); const j = now.current.journey; if (j?.reply.effect === "pause") void act({ type: "command", name: "refresh" }); else if (j) void speak(j); }, [speak, hush, act]);
  const tell = useCallback(async (key: string, english?: string, listenAfter = true) => {
    if (!now.current.live) { setPhase(resting(now.current.journey)); return; }
    hush();
    if (await aside(key, english) && listenAfter) after();
  }, [aside, after, hush]);
  const takeApproval = useCallback(() => { const a = approval.current; approval.current = false; return a; }, []);
  const togglePause = useCallback(() => setPaused((p) => { if (p) v.mouth.resume(); else v.mouth.pause(); return !p; }), [v]);
  const level = useCallback(() => v.ears.level(), [v]);
  const clearNotice = useCallback(() => { setNotice(null); setPhase(resting(now.current.journey)); }, []);

  useEffect(() => {
    void v.langs.load().then(() => voicesChanged((n) => n + 1));
    void MicrophoneController.permission().then((p) => { if (p === "granted") allowed.current = true; });
    const on = () => { v.langs.refresh(); voicesChanged((n) => n + 1); };
    window.speechSynthesis?.addEventListener?.("voiceschanged", on);
    // Nothing listens or talks while the page is hidden. Coming back asks the open question again.
    const seen = () => {
      if (document.hidden) { v.door.close(); if (["listening", "speaking", "greeting", "error"].includes(now.current.phase)) { hush(); setPhase(resting(now.current.journey)); } return; }
      const j = now.current.journey;
      if (now.current.live && j && !now.current.busy && talks(now.current.path)) { hush(); void utter(lastQuestion(j.reply.text), j.reply.textLang).then((ok) => { if (ok) afterRef.current(); }); }
    };
    // The whole screen is the button. A blind passenger never has to find a small one.
    const touch = () => {
      if (!talks(now.current.path) || now.current.busy) return;
      if (waiting.current) { const f = waiting.current; waiting.current = null; f(); return; }
      if (now.current.live && now.current.journey && ["speaking", "greeting"].includes(now.current.phase)) { hush(); afterRef.current(); return; }
      if (asleep.current && voiceOn()) void startRef.current();
    };
    const free = (e: Event) => !(e.target as Element | null)?.closest?.(CONTROLS);
    // Any press at all, even on a button, lets the voice speak by itself from then on.
    const prime = () => { if (voiceOn()) v.mouth.prime(); };
    const click = (e: MouseEvent) => { if (free(e) && !getSelection()?.toString()) touch(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && now.current.live && talks(now.current.path)) return void sleep(false);
      if ((e.key === " " || e.key === "Enter") && !e.repeat && free(e) && (waiting.current || asleep.current || now.current.live) && talks(now.current.path)) { e.preventDefault(); touch(); }
    };
    // Someone typing in a form is not interrupted, and the room is not taken for an answer.
    const typing = () => { if (now.current.phase === "listening") { hush(); setPhase(resting(now.current.journey)); } };
    document.addEventListener("visibilitychange", seen); document.addEventListener("click", prime, true); document.addEventListener("keydown", prime, true); document.addEventListener("click", click); document.addEventListener("keydown", key); document.addEventListener("input", typing);
    return () => {
      window.speechSynthesis?.removeEventListener?.("voiceschanged", on);
      document.removeEventListener("visibilitychange", seen); document.removeEventListener("click", prime, true); document.removeEventListener("keydown", prime, true); document.removeEventListener("click", click); document.removeEventListener("keydown", key); document.removeEventListener("input", typing);
      v.mouth.stop(); v.ears.cancel(); v.mic.close(); v.door.close();
    };
  }, [v, hush, utter, sleep]);
  // Leaving the assistant's screens closes the microphone. Coming back opens it again.
  const before = useRef(path);
  useEffect(() => {
    const was = talks(before.current), is = talks(path);
    before.current = path;
    if (was && !is) { hush(); v.door.close(); setPhase(resting(now.current.journey)); waiting.current = null; }
    else if (!is || !now.current.live || !now.current.journey || now.current.busy) return;
    else if (!was) void speak(now.current.journey);
    else if (["idle", "confirm", "done"].includes(now.current.phase)) after();
  }, [v, path, hush, speak, after]);

  const code = journey?.context.language ?? prefs.language ?? "en";
  const canSpeak = voices > 0 && !prefs.textOnly && !prefs.screenReader && v.mouth.available(journey?.reply.textLang ?? code);
  const canListen = voices > 0 && !prefs.textOnly && v.langs.listen(code) !== null;
  const value = useMemo<Ctx>(() => ({
    journey, phase, lines, interim, notice, saying, live, busy, paused, draft, setDraft, open, act, say, start, tell, takeApproval, mic, replay, togglePause, quiet, clearNotice, level, canSpeak, canListen, langs: v.langs, paid, setPaid,
  }), [journey, phase, lines, interim, notice, saying, live, busy, paused, draft, open, act, say, start, tell, takeApproval, mic, replay, togglePause, quiet, clearNotice, level, canSpeak, canListen, v, paid, setPaid]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
