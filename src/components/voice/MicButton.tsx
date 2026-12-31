"use client";
import { motion } from "framer-motion";
import { AudioLines, Check, CircleQuestionMark, Ellipsis, Mic, MicOff, Square, TriangleAlert, Volume2 } from "lucide-react";
import { useJourney } from "@/components/providers/journey";
import { PHASE_LABEL, type Phase } from "@/voice/VoiceFeedbackManager";
import { PHASE_COLOR } from "./VoiceLine";

const ICON: Record<Phase, typeof Mic> = { idle: Mic, allow: Mic, greeting: AudioLines, listening: Square, processing: Ellipsis, speaking: Volume2, confirm: CircleQuestionMark, error: TriangleAlert, done: Check };
const NEXT: Record<Phase, string> = { idle: "Speak", allow: "Waiting for the microphone", greeting: "Interrupt and speak", listening: "Stop listening", processing: "Please wait", speaking: "Interrupt and speak", confirm: "Speak your answer", error: "Try speaking again", done: "Speak" };

/** One control for every state. Icon, colour, ring and wording all change, so no single cue carries the meaning. */
export function MicButton({ size = 132 }: { size?: number }) {
  const { phase, mic, canListen, busy } = useJourney();
  const Icon = canListen ? ICON[phase] : MicOff, live = phase === "listening";
  return (
    <motion.button type="button" onClick={mic} disabled={!canListen} aria-disabled={busy} aria-label={canListen ? NEXT[phase] : "Voice is not available"} aria-pressed={live}
      whileTap={{ scale: 0.95 }} className={`relative grid shrink-0 place-items-center rounded-full border-4 bg-panel disabled:opacity-80 ${live ? "text-on-accent" : ""}`} style={{ width: size, height: size, borderColor: PHASE_COLOR[phase], color: live ? undefined : phase === "idle" ? "var(--accent-ink)" : PHASE_COLOR[phase], background: live ? "var(--accent)" : undefined, borderStyle: phase === "error" ? "dashed" : "solid" }}>
      {live && <motion.span aria-hidden className="absolute inset-0 rounded-full border-4 border-accent" initial={{ scale: 1, opacity: 0.7 }} animate={{ scale: 1.35, opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />}
      <Icon style={{ width: size * 0.38, height: size * 0.38 }} strokeWidth={2.2} aria-hidden />
    </motion.button>
  );
}
export function PhaseText({ className = "" }: { className?: string }) {
  const { phase, canListen } = useJourney();
  return <p className={`font-semibold ${className}`} style={{ color: phase === "idle" ? "var(--soft)" : PHASE_COLOR[phase] }}>{!canListen && ["idle", "confirm"].includes(phase) ? (phase === "idle" ? "Type or tap to answer" : "Waiting for your answer") : phase === "idle" || canListen ? PHASE_LABEL[phase] : PHASE_LABEL[phase].split(".")[0]}</p>;
}
