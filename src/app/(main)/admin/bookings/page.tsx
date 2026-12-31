import { Act } from "@/components/admin/Act";
import { Table } from "@/components/admin/bits";
import { Status, statusLabel } from "@/components/booking/Status";
import { Button } from "@/components/ui";
import { BookingStatus } from "@/generated/prisma/enums";
import { rupees, shortDate } from "@/domain/format";
import { bookings } from "@/server/admin";
import { admin } from "@/server/page";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await admin();
  const s = await searchParams, q = String(s.q ?? "").slice(0, 30), status = s.status && s.status in BookingStatus ? (s.status as BookingStatus) : undefined;
  const rows = await bookings(q, status);
  return (
    <>
      <form className="mb-5 flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1"><span className="mb-1.5 block font-semibold">Reference or PNR</span><input name="q" defaultValue={q} className="field" /></label><label className="min-w-56"><span className="mb-1.5 block font-semibold">Status</span><select name="status" defaultValue={status ?? ""} className="field"><option value="">Any status</option>{["CONFIRMED", "RECONCILIATION_REQUIRED", "PAYMENT_PENDING", "EXPIRED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].map((x) => <option key={x} value={x}>{statusLabel(x as BookingStatus)}</option>)}</select></label><Button type="submit">Search</Button></form>
      <p className="mb-3 text-soft">Passenger names, phone numbers and seats are not shown here.</p>
      {rows.length ? <Table caption="Bookings" head={["Reference", "Trip", "Amount", "Status", "History"]}>{rows.map((b) => <tr key={b.id}><th scope="row" className="font-bold">{b.reference}{b.isDemo && <span className="block text-[0.88rem] font-normal text-soft">Demo</span>}</th><td>{b.route}<span className="block text-soft">{shortDate(b.travelDate)}</span></td><td>{rupees(b.totalPaise)}</td><td><Status s={b.status} />{b.failureReason && <span className="block text-soft">{b.failureReason}</span>}{b.status === "RECONCILIATION_REQUIRED" && <div className="mt-2"><Act path={`/api/admin/bookings/${b.id}`} done="Checked with the operator." label={`Check ${b.reference} with the operator`}>Check with operator</Act></div>}</td><td><details><summary className="link min-h-11">{b.events.length} steps</summary><ol className="mt-1 grid gap-1 text-[0.93rem]">{b.events.map((e, i) => <li key={i}>{new Date(e.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}: {statusLabel(e.to)}{e.note && `. ${e.note}`}</li>)}</ol></details></td></tr>)}</Table> : <p>No bookings match.</p>}
    </>
  );
}
