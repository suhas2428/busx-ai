import { Act } from "@/components/admin/Act";
import { Table } from "@/components/admin/bits";
import { Button } from "@/components/ui";
import { users } from "@/server/admin";
import { admin } from "@/server/page";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await admin(), q = String((await searchParams).q ?? "").slice(0, 80), rows = await users(q);
  return (
    <>
      <form className="mb-5 flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1"><span className="mb-1.5 block font-semibold">Name or email</span><input name="q" defaultValue={q} className="field" /></label><Button type="submit">Search</Button></form>
      {rows.length ? <Table caption="Users" head={["Name", "Email", "Role", "Bookings", "Access"]}>{rows.map((u) => <tr key={u.id}><th scope="row" className="font-semibold">{u.name}</th><td>{u.email}</td><td>{u.role === "ADMIN" ? "Administrator" : "Passenger"}</td><td>{u.bookings}</td><td>{u.id === me.id ? "You" : <><span className={u.suspended ? "font-semibold text-bad-ink" : "text-ok-ink"}>{u.suspended ? "Suspended" : "Active"}</span><div className="mt-1"><Act path={`/api/admin/users/${u.id}`} method="PATCH" body={{ suspended: !u.suspended }} done="Saved." label={`${u.suspended ? "Restore" : "Suspend"} ${u.name}`} ask={u.suspended ? undefined : `Suspend ${u.name}? They will be signed out everywhere.`}>{u.suspended ? "Restore" : "Suspend"}</Act></div></>}</td></tr>)}</Table> : <p>No users match.</p>}
    </>
  );
}
