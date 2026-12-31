"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Check, LinkButton, Notice } from "@/components/ui";
import { rupees } from "@/domain/format";
import { api, ApiError, messageOf } from "@/lib/api";

export function CancelForm({ id, refundPaise }: { id: string; refundPaise: number }) {
  const router = useRouter();
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function go() {
    if (!sure) { setError("Tick the box to confirm first."); return; }
    setBusy(true); setError("");
    try { await api(`/api/bookings/${id}/cancel`, { body: { refundPaise } }); router.push(`/bookings/${id}`); router.refresh(); }
    catch (e) { setError(messageOf(e)); setBusy(false); if (e instanceof ApiError && e.code === "QUOTE_CHANGED") router.refresh(); }
  }
  return (
    <div className="grid gap-4">
      <Check label={`Cancel all seats and return ${rupees(refundPaise)}`} hint="This cannot be undone." checked={sure} onChange={setSure} />
      {error && <Notice tone="bad" live>{error}</Notice>}
      <div className="flex flex-wrap gap-3"><Button look="danger" busy={busy} onClick={go}>Cancel booking</Button><LinkButton look="secondary" href={`/bookings/${id}`}>Keep booking</LinkButton></div>
    </div>
  );
}
