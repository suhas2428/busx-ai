import { Act } from "@/components/admin/Act";
import { supportRequests } from "@/server/admin";
import { admin } from "@/server/page";
const LABEL = { OPEN: "Open", IN_PROGRESS: "In progress", RESOLVED: "Resolved" };
export default async function Page() {
  await admin();
  const rows = await supportRequests();
  if (!rows.length) return <p>No support requests yet.</p>;
  return <ul className="grid gap-4">{rows.map((r) => <li key={r.id} className="card p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2>{r.subject}</h2><p className={r.status === "RESOLVED" ? "text-ok-ink" : "font-semibold text-warn-ink"}>{LABEL[r.status]}</p></div><p className="text-soft">{r.id}, {new Date(r.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}{r.bookingRef && `, booking ${r.bookingRef}`}{r.email ? <>, <a className="link" href={`mailto:${r.email}`}>{r.email}</a></> : ", guest with no email"}</p><p className="my-3 whitespace-pre-wrap">{r.message}</p><div className="flex flex-wrap gap-3">{r.status === "OPEN" && <Act path={`/api/admin/support/${r.id}`} method="PATCH" body={{ status: "IN_PROGRESS" }} done="Saved." label={`Start work on ${r.id}`}>Start work</Act>}{r.status !== "RESOLVED" ? <Act path={`/api/admin/support/${r.id}`} method="PATCH" body={{ status: "RESOLVED" }} done="Saved." label={`Resolve ${r.id}`}>Resolve</Act> : <Act path={`/api/admin/support/${r.id}`} method="PATCH" body={{ status: "OPEN" }} done="Saved." label={`Reopen ${r.id}`}>Reopen</Act>}</div></li>)}</ul>;
}
