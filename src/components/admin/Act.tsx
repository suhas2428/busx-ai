"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
/** A button that calls one admin endpoint, then reloads the page's data. */
export function Act({ path, method = "POST", body, children, done, label, ask }: { path: string; method?: string; body?: object; children: React.ReactNode; done: string; label?: string; ask?: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  return <span className="inline-flex flex-col gap-1"><Button look="secondary" busy={busy} aria-label={label} onClick={async () => { if (ask && !window.confirm(ask)) return; setBusy(true); setMsg(""); try { await api(path, { method, body }); setMsg(done); router.refresh(); } catch (e) { setMsg(messageOf(e)); } setBusy(false); }}>{children}</Button><span role="status" className="text-[0.9rem] text-soft">{msg}</span></span>;
}
