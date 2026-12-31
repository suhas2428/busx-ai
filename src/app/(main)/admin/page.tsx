import Link from "next/link";
import { Bars, Tile } from "@/components/admin/bits";
import { Notice } from "@/components/ui";
import { rupees, shortDate } from "@/domain/format";
import { demoMode } from "@/server/mode";
import { overview } from "@/server/admin";
import { admin } from "@/server/page";

const words = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ");
export default async function Page() {
  await admin();
  const o = await overview();
  return (
    <div className="grid gap-6">
      {demoMode() && <Notice tone="demo">Demo mode is on. These totals include simulated bookings and payments.</Notice>}
      {o.needsAttention > 0 && <Notice tone="warn"><Link className="link" href="/admin/bookings?status=RECONCILIATION_REQUIRED">{o.needsAttention} paid {o.needsAttention === 1 ? "booking is" : "bookings are"} waiting for the operator</Link></Notice>}
      <p className="text-soft">Last {o.days} days</p>
      <dl className="-mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Tile label="Confirmed bookings" value={String(o.confirmed)} note={`${o.cancelled} cancelled`} /><Tile label="Booking value" value={rupees(o.revenuePaise)} note={`${rupees(o.feePaise)} in service fees`} /><Tile label="Not completed" value={String(o.notCompleted)} note="Holds that ran out or failed" /><Tile label="Open support requests" value={String(o.openSupport)} /></dl>
      <div className="grid gap-6 lg:grid-cols-2">
        <Bars title="Confirmed bookings by day" unit="Bookings" rows={o.daily.map((d) => ({ label: shortDate(d.day), count: d.count }))} empty="No confirmed bookings in the last 14 days." />
        <Bars title="Popular routes" unit="Bookings" rows={o.routes} empty="No confirmed bookings yet." />
        <Bars title="Conversations by language" unit="Conversations" rows={o.languages} empty="No conversations yet." />
        <Bars title="Payments" unit="Payments" rows={o.payments.map((p) => ({ label: words(p.label), count: p.count }))} empty="No payments yet." />
        <Bars title="Refunds" unit="Refunds" rows={o.refunds.map((r) => ({ label: `${words(r.status)}, ${rupees(r.amountPaise)}`, count: r.count }))} empty="No refunds yet." />
        <Bars title="Messages" unit="Messages" rows={o.notifications.map((n) => ({ label: `${({ WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email" } as Record<string, string>)[n.channel] ?? words(n.channel)}: ${n.status.toLowerCase()}`, count: n.count }))} empty="No messages yet." />
      </div>
    </div>
  );
}
