"use client";
import { MotionConfig } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { PREFS_COOKIE, type Prefs } from "@/lib/prefs";

interface Ctx { prefs: Prefs; set(p: Partial<Prefs>): void; /** Saved to the server as well as this device. */ synced: boolean; setSynced(on: boolean): Promise<void> }
const C = createContext<Ctx | null>(null);
export const usePrefs = () => useContext(C)!;

const split = (p: Prefs) => ({
  preferences: { language: p.language ?? "en", speechRate: p.speechRate, voiceGender: p.voiceGender },
  accessibility: { theme: p.theme, textScale: p.textScale, reducedMotion: p.reducedMotion, screenReader: p.screenReader, textOnly: p.textOnly, handsFree: p.handsFree },
});
async function push(p: Prefs) {
  const s = split(p);
  await Promise.all([api("/api/user/preferences", { method: "PUT", body: s.preferences }), api("/api/user/accessibility", { method: "PUT", body: s.accessibility })]);
}

export function PrefsProvider({ initial, initialSynced, children }: { initial: Prefs; initialSynced: boolean; children: React.ReactNode }) {
  const [prefs, setPrefs] = useState(initial);
  const [synced, mark] = useState(initialSynced);

  const set = useCallback((p: Partial<Prefs>) => setPrefs((old) => ({ ...old, ...p })), []);
  useEffect(() => {
    document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(prefs))}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const h = document.documentElement;
    h.dataset.theme = prefs.theme;
    h.dataset.motion = prefs.reducedMotion ? "reduced" : "full";
    h.style.setProperty("--scale", String(prefs.textScale));
    if (!synced || prefs === initial) return;
    // Dragging through several choices sends only the last one.
    const t = setTimeout(() => void push(prefs).catch(() => undefined), 800);
    return () => clearTimeout(t);
  }, [prefs, synced, initial]);

  const setSynced = useCallback(async (on: boolean) => {
    if (on) await push(prefs);
    else await Promise.all([api("/api/user/preferences", { method: "DELETE" }), api("/api/user/accessibility", { method: "DELETE" })]);
    mark(on);
  }, [prefs]);

  const value = useMemo(() => ({ prefs, set, synced, setSynced }), [prefs, set, synced, setSynced]);
  return <C.Provider value={value}><MotionConfig reducedMotion={prefs.reducedMotion ? "always" : "user"}>{children}</MotionConfig></C.Provider>;
}
