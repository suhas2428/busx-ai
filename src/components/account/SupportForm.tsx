"use client";
import { useState } from "react";
import { Button, Field, Notice } from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";
export function SupportForm({ reference }: { reference: string }) {
  const [v, setV] = useState({ subject: "", message: "", bookingRef: reference }), [errors, setErrors] = useState<Record<string, string>>({}), [out, setOut] = useState<{ tone: "ok" | "bad"; text: string } | null>(null), [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({}); setOut(null);
    try { const r = await api<{ id: string }>("/api/support", { body: { ...v, bookingRef: v.bookingRef || undefined } }); setOut({ tone: "ok", text: `Your message is saved as request ${r.id}. Keep this number in case you contact us again.` }); setV({ subject: "", message: "", bookingRef: "" }); }
    catch (err) { if (err instanceof ApiError && err.code === "INVALID_INPUT") setErrors(err.details as Record<string, string>); else setOut({ tone: "bad", text: messageOf(err) }); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} noValidate className="card grid gap-5 p-5">
      <Field label="Subject" error={errors.subject}>{(p) => <input {...p} value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} />}</Field>
      <Field label="Booking reference (optional)" error={errors.bookingRef}>{(p) => <input {...p} autoComplete="off" value={v.bookingRef} onChange={(e) => setV({ ...v, bookingRef: e.target.value })} />}</Field>
      <Field label="What happened?" error={errors.message}>{(p) => <textarea {...p} rows={5} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} />}</Field>
      {out && <Notice tone={out.tone} live>{out.text}</Notice>}
      <Button type="submit" busy={busy}>Send message</Button>
    </form>
  );
}
