"use client";
import { Download, Mail, MessageCircle, MessageSquareText, Share2 } from "lucide-react";
import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { api, messageOf } from "@/lib/api";

const NAME = { whatsapp: "WhatsApp", sms: "SMS", email: "email" };
type Result = { tone: "ok" | "bad" | "demo"; text: string; preview?: string };

/** Says exactly what happened to each message: sent, failed, or only simulated. */
export function TicketActions({ id, reference, share, hasEmail }: { id: string; reference: string; share: string; hasEmail: boolean }) {
  const [busy, setBusy] = useState(""), [out, setOut] = useState<Result | null>(null);
  async function send(channel: keyof typeof NAME) {
    setBusy(channel); setOut(null);
    try {
      const r = await api<{ status: string; to: string; preview?: string }>(`/api/notifications/${channel}`, { body: { bookingId: id } });
      setOut(r.status === "SENT" ? { tone: "ok", text: `Ticket sent by ${NAME[channel]} to ${r.to}.` } : r.status === "SIMULATED" ? { tone: "demo", text: `Demo only: nothing was sent. With ${NAME[channel]} connected, this would go to ${r.to}:`, preview: r.preview } : { tone: "bad", text: `The ${NAME[channel]} message could not be sent. Try again, or download the ticket.` });
    } catch (e) { setOut({ tone: "bad", text: messageOf(e) }); }
    setBusy("");
  }
  async function download() {
    setBusy("pdf"); setOut(null);
    try {
      const r = await fetch(`/api/bookings/${id}/ticket`);
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = url; a.download = `BUSX-${reference}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setOut({ tone: "ok", text: "Your ticket has been downloaded." });
    } catch { setOut({ tone: "bad", text: "The ticket could not be downloaded. Check your connection, then try again." }); }
    setBusy("");
  }
  async function pass() {
    try {
      if (navigator.share) { await navigator.share({ title: "Bus ticket", text: share }); return; }
      await navigator.clipboard.writeText(share);
      setOut({ tone: "ok", text: "Ticket details copied. Paste them into any message." });
    } catch (e) { if ((e as Error).name !== "AbortError") setOut({ tone: "bad", text: "Sharing is not available here. Download the ticket instead." }); }
  }
  return (
    <div className="no-print">
      <div className="grid gap-3 sm:grid-cols-2">
        <Button busy={busy === "pdf"} onClick={download}><Download className="size-5" aria-hidden />Download ticket</Button>
        <Button look="secondary" onClick={pass}><Share2 className="size-5" aria-hidden />Share ticket</Button>
        <Button look="secondary" busy={busy === "whatsapp"} onClick={() => send("whatsapp")}><MessageCircle className="size-5" aria-hidden />Send to WhatsApp</Button>
        <Button look="secondary" busy={busy === "sms"} onClick={() => send("sms")}><MessageSquareText className="size-5" aria-hidden />Send by SMS</Button>
        {hasEmail && <Button look="secondary" busy={busy === "email"} onClick={() => send("email")}><Mail className="size-5" aria-hidden />Send by email</Button>}
      </div>
      <div role="status" className="mt-4">{out && <Notice tone={out.tone}>{out.text}{out.preview && <p className="mt-2 border-l-4 border-line pl-3 text-soft">{out.preview}</p>}</Notice>}</div>
    </div>
  );
}
