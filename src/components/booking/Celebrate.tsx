"use client";
import { motion } from "framer-motion";
/** The route is drawn to its end, and the last stop is ticked. */
export function Celebrate() {
  return (
    <svg viewBox="0 0 400 84" className="mb-5 w-full max-w-md" aria-hidden="true">
      <motion.path d="M16 58 C 90 58 100 24 180 24 S 270 50 330 42" fill="none" stroke="var(--accent-ink)" strokeWidth="5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: "easeInOut" }} />
      <circle cx="16" cy="58" r="8" fill="var(--bg)" stroke="var(--accent-ink)" strokeWidth="5" />
      <motion.circle cx="358" cy="42" r="30" fill="var(--ok)" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.8, type: "spring", stiffness: 260, damping: 15 }} />
      <motion.path d="M344 43l10 10 18-20" fill="none" stroke="var(--bg)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.05, duration: 0.3 }} />
    </svg>
  );
}
