"use client";
import { motion } from "framer-motion";
/** A short sideways step, like moving along a route. */
export function PageMotion({ children }: { children: React.ReactNode }) {
  return <motion.div initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}>{children}</motion.div>;
}
