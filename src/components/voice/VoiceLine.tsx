"use client";
import { useEffect, useRef } from "react";
import { usePrefs } from "@/components/providers/prefs";
import type { Phase } from "@/voice/VoiceFeedbackManager";

const COLOR: Record<Phase, string> = { idle: "var(--edge)", allow: "var(--warn-ink)", greeting: "var(--accent-ink)", listening: "var(--accent-ink)", processing: "var(--blue-ink)", speaking: "var(--blue-ink)", confirm: "var(--warn-ink)", error: "var(--bad-ink)", done: "var(--ok-ink)" };

/**
 * The route line. At rest it is a road between two stops. When someone speaks it becomes their voice.
 * While listening on a computer it shows the real microphone level; phones do not share that, so it moves gently instead.
 */
export function VoiceLine({ phase, level, height = 96, gap = 0 }: { phase: Phase; level(): number; height?: number; gap?: number }) {
  const line = useRef<SVGPathElement>(null), dot = useRef<SVGCircleElement>(null);
  const { prefs } = usePrefs();
  useEffect(() => {
    const W = 1000, mid = height / 2;
    const still = prefs.reducedMotion || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, amp = 0;
    const draw = (t: number) => {
      const s = t / 1000, heard = level();
      const want = phase === "listening" ? 0.16 + Math.max(heard, heard ? 0 : 0.12) * 0.9 : phase === "speaking" || phase === "greeting" ? 0.45 + 0.2 * Math.sin(s * 5) * Math.sin(s * 1.7) : phase === "processing" ? 0.05 : 0;
      amp += ((still ? (want ? 0.4 : 0) : want) - amp) * 0.18;
      const pts: string[] = [];
      for (let x = 0; x <= W; x += 8) {
        // Tallest beside the microphone, flat at both stops.
        const env = Math.sin((Math.PI * x) / W) ** 1.6, k = still ? 0 : s;
        const y = mid + env * amp * mid * (0.6 * Math.sin(x / 26 + k * 9) + 0.4 * Math.sin(x / 11 - k * 13));
        pts.push(`${x ? "L" : "M"}${x} ${y.toFixed(1)}`);
      }
      line.current?.setAttribute("d", pts.join(""));
      if (dot.current) { const p = still ? 0.5 : (s * 0.45) % 1; dot.current.setAttribute("cx", String(p * W)); dot.current.style.opacity = phase === "processing" ? "1" : "0"; }
      if (!still && !(want === 0 && amp < 0.002)) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    if (still) { amp = 1; draw(0); }
    return () => cancelAnimationFrame(raf);
  }, [phase, level, height, prefs.reducedMotion]);
  return (
    <svg viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height, maskImage: gap ? `linear-gradient(90deg, #000 calc(50% - ${gap}px), transparent calc(50% - ${gap}px), transparent calc(50% + ${gap}px), #000 calc(50% + ${gap}px))` : undefined }} aria-hidden="true" focusable="false">
      <path ref={line} d={`M0 ${height / 2}L1000 ${height / 2}`} fill="none" stroke={COLOR[phase]} strokeWidth={4} strokeLinecap="round" strokeDasharray={phase === "error" ? "18 14" : undefined} vectorEffect="non-scaling-stroke" className="transition-[stroke] duration-300" />
      <circle ref={dot} cy={height / 2} r="7" fill={COLOR.processing} style={{ opacity: 0 }} />
    </svg>
  );
}
export { COLOR as PHASE_COLOR };
