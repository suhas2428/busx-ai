import { CircleCheck, CircleMinus, FlaskConical, TriangleAlert } from "lucide-react";
import { Table } from "@/components/admin/bits";
import { services } from "@/server/admin";
import { admin } from "@/server/page";
const MODE = { live: ["Connected", "text-ok-ink", CircleCheck], demo: ["Simulated", "text-warn-ink", FlaskConical], browser: ["Using the browser's own voice", "text-warn-ink", FlaskConical], rules: ["Using built-in rules", "text-warn-ink", FlaskConical], off: ["Not set up", "text-bad-ink", CircleMinus] } as const;
export default async function Page() {
  await admin();
  const s = await services();
  return (
    <div className="grid gap-8">
      <section><h2 className="mb-3">Connections</h2><Table caption="Connections" head={["Service", "State", "Server settings it needs"]}>{s.configured.map((c) => { const [label, color, Icon] = MODE[c.mode as keyof typeof MODE]; return <tr key={c.name}><th scope="row" className="font-semibold">{c.name}</th><td><span className={`inline-flex items-center gap-1.5 font-semibold ${color}`}><Icon className="size-5" aria-hidden />{label}</span></td><td className="text-soft">{c.needs}</td></tr>; })}</Table></section>
      <section><h2 className="mb-3">Recent health</h2>{s.health.length ? <Table caption="Recent health" head={["Service", "Last call", "Response time", "Successes", "Failures"]}>{s.health.map((h) => <tr key={h.service}><th scope="row" className="font-semibold">{h.service}</th><td><span className={`inline-flex items-center gap-1.5 font-semibold ${h.ok ? "text-ok-ink" : "text-bad-ink"}`}>{h.ok ? <CircleCheck className="size-5" aria-hidden /> : <TriangleAlert className="size-5" aria-hidden />}{h.ok ? "Worked" : "Failed"}</span><span className="block text-soft">{new Date(h.checkedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}</span>{h.lastError && <span className="block text-soft">{h.lastError}</span>}</td><td>{h.latencyMs === null ? "" : `${h.latencyMs} ms`}</td><td>{h.successes}</td><td>{h.failures}</td></tr>)}</Table> : <p className="text-soft">No outside service has been called yet. Demo adapters are not counted.</p>}</section>
    </div>
  );
}
