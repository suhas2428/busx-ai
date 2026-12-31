"use client";
import { motion } from "framer-motion";
import { useEffect } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui";

const ROAD = "M40 210 C 150 210 150 110 270 110 S 420 190 560 130";
const VOICE = "M40 160 " + Array.from({ length: 66 }, (_, i) => { const x = 40 + (i + 1) * 8, e = Math.sin((Math.PI * (i + 1)) / 66) ** 1.5; return `L${x} ${(160 + e * 62 * Math.sin(i / 1.35) * (0.65 + 0.35 * Math.sin(i / 4))).toFixed(1)}`; }).join(" ");

/** One sequence: a bus crosses the route between two towns, the route becomes a voice, and the voice becomes the logo. */
export function Intro({ onDone }: { onDone(): void }) {
  // Someone whose device asks for less motion goes straight to the page. CSS hides the first frame.
  useEffect(() => { const t = setTimeout(onDone, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 5600); return () => clearTimeout(t); }, [onDone]);
  return (
    <motion.div className="intro fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg px-6 text-center" exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
      <div className="relative w-full max-w-2xl" aria-hidden>
        <svg viewBox="0 0 600 290" className="w-full overflow-visible">
          <motion.g animate={{ opacity: [1, 1, 0] }} transition={{ duration: 2.7, times: [0, 0.82, 1] }}>
            <motion.path d={ROAD} fill="none" stroke="var(--line)" strokeWidth="14" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9 }} />
            <motion.path d={ROAD} fill="none" stroke="var(--accent-ink)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, delay: 0.5, ease: "easeInOut" }} />
            {[[40, 210], [560, 130]].map(([x, y], i) => <motion.circle key={x} cx={x} cy={y} r="11" fill="var(--bg)" stroke="var(--accent-ink)" strokeWidth="5" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 1.9, type: "spring", stiffness: 260, damping: 16 }} />)}
            <g>
              <g transform="translate(-26 -46)"><rect width="52" height="32" rx="7" fill="var(--ink)" /><path d="M7 8h9v9H7zM20 8h9v9h-9zM33 8h12v9H33z" fill="var(--bg)" /><circle cx="13" cy="33" r="5.5" fill="var(--bg)" stroke="var(--ink)" strokeWidth="3" /><circle cx="39" cy="33" r="5.5" fill="var(--bg)" stroke="var(--ink)" strokeWidth="3" /></g>
              <animateMotion dur="1.6s" begin="0.5s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.4 1" path={ROAD} />
            </g>
          </motion.g>
          <motion.path d={VOICE} fill="none" stroke="var(--accent-ink)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 10px var(--accent))", transformOrigin: "300px 160px" }}
            initial={{ opacity: 0, scaleY: 0, scaleX: 1 }} animate={{ opacity: [0, 1, 1, 1, 0], scaleY: [0, 1, 0.45, 1.1, 0.5], scaleX: [1, 1, 1, 1, 0.12] }} transition={{ delay: 2.5, duration: 1.35, times: [0, 0.25, 0.5, 0.75, 1] }} />
        </svg>
        <motion.div className="absolute inset-0 grid place-items-center" initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 3.7, type: "spring", stiffness: 190, damping: 17 }}>
          <span className="flex items-center gap-4 sm:gap-5"><LogoMark className="size-20 sm:size-28" /><span className="text-5xl font-bold tracking-tight [font-stretch:80%] sm:text-7xl">BUSX AI</span></span>
        </motion.div>
      </div>
      <p className="max-w-[34rem] text-[1.15rem] sm:text-[1.3rem]">Travel should be easy for everyone. Meet BUSX AI — your personal voice assistant for accessible bus journeys.</p>
      <Button look="quiet" className="mt-6" onClick={onDone} autoFocus>Skip intro</Button>
    </motion.div>
  );
}
