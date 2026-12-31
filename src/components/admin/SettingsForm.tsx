"use client";
import { useState } from "react";
import { Button, Field, Notice, Switch } from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";
import type { Settings } from "@/lib/settings";

const NUM = [["seatHoldMinutes", "Minutes a seat is held", "5 to 30"], ["serviceFee", "Service fee per seat, in rupees", "0 to 500"], ["bookingWindowDays", "Days ahead that can be booked", "7 to 180"], ["conversationRetentionDays", "Days to keep conversations", "1 to 365"], ["passengerRetentionDays", "Days to keep passenger details after travel", "30 to 730"]] as const;
export function SettingsForm({ settings: s, template }: { settings: Settings; template: { subject: string; body: string } }) {
  const [v, setV] = useState<Record<string, string>>({ seatHoldMinutes: String(s.seatHoldMinutes), serviceFee: String(s.serviceFeePaise / 100), bookingWindowDays: String(s.bookingWindowDays), conversationRetentionDays: String(s.conversationRetentionDays), passengerRetentionDays: String(s.passengerRetentionDays), supportPhone: s.supportPhone }), [on, setOn] = useState(s.bookingsEnabled), [t, setT] = useState(template);
  const [msg, setMsg] = useState<{ at: string; tone: "ok" | "bad"; text: string } | null>(null), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState("");
  const run = async (at: string, path: string, body: object) => { setBusy(at); setMsg(null); setErrors({}); try { await api(path, { method: "PUT", body }); setMsg({ at, tone: "ok", text: "Saved." }); } catch (e) { const x = e instanceof ApiError && e.code === "INVALID_INPUT" ? (e.details as Record<string, string>) : {}; setErrors(x.serviceFeePaise ? { ...x, serviceFee: x.serviceFeePaise } : x); setMsg({ at, tone: "bad", text: messageOf(e) }); } setBusy(""); };
  const note = (at: string) => msg?.at === at && <Notice tone={msg.tone} live>{msg.text}</Notice>;
  return (
    <div className="grid max-w-3xl gap-8">
      <form className="card grid gap-5 p-5" noValidate onSubmit={(e) => { e.preventDefault(); void run("s", "/api/admin/settings", { seatHoldMinutes: +v.seatHoldMinutes, serviceFeePaise: Math.round(+v.serviceFee * 100), bookingWindowDays: +v.bookingWindowDays, conversationRetentionDays: +v.conversationRetentionDays, passengerRetentionDays: +v.passengerRetentionDays, supportPhone: v.supportPhone, bookingsEnabled: on }); }}>
        <h2>Bookings and data</h2>
        <Switch label="Accept new bookings" hint="Turn off during maintenance. Existing bookings are not affected." checked={on} onChange={setOn} />
        <div className="grid gap-5 sm:grid-cols-2">{NUM.map(([k, l, h]) => <Field key={k} label={l} hint={h} error={errors[k]}>{(p) => <input {...p} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>)}<Field label="Support phone number" hint="Shown on tickets and the help page." error={errors.supportPhone}>{(p) => <input {...p} type="tel" value={v.supportPhone} onChange={(e) => setV({ ...v, supportPhone: e.target.value })} />}</Field></div>
        {note("s")}<Button type="submit" busy={busy === "s"} className="w-fit">Save settings</Button>
      </form>
      <form className="card grid gap-5 p-5" noValidate onSubmit={(e) => { e.preventDefault(); void run("t", "/api/admin/template", t); }}>
        <div><h2>Ticket message</h2><p className="mt-1 text-soft">Used for email. WhatsApp and SMS use the wording approved with each provider, filled in with the same details. Blanks: {"{name}, {route}, {when}, {seats}, {boarding}, {pnr}"}.</p></div>
        <Field label="Subject" error={errors.subject}>{(p) => <input {...p} value={t.subject} onChange={(e) => setT({ ...t, subject: e.target.value })} />}</Field>
        <Field label="Message" error={errors.body}>{(p) => <textarea {...p} rows={4} value={t.body} onChange={(e) => setT({ ...t, body: e.target.value })} />}</Field>
        {note("t")}<Button type="submit" busy={busy === "t"} className="w-fit">Save message</Button>
      </form>
    </div>
  );
}
