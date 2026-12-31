"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePrefs } from "@/components/providers/prefs";
import { Button, Facts, Field, Heading, LinkButton, Notice, Switch } from "@/components/ui";
import { language } from "@/domain/languages";
import { api, messageOf } from "@/lib/api";

export function Profile({ user, routes }: { user: { name: string; email: string; admin: boolean } | null; routes: string[] }) {
  const router = useRouter(), { prefs: p, synced, setSynced } = usePrefs();
  const [name, setName] = useState(user?.name ?? ""), [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null), [busy, setBusy] = useState("");
  const run = async (key: string, f: () => Promise<unknown>, done: string) => { setBusy(key); setMsg(null); try { await f(); setMsg({ tone: "ok", text: done }); } catch (e) { setMsg({ tone: "bad", text: messageOf(e) }); } setBusy(""); };
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="-mb-6"><Heading sub={user ? user.email : "You are using BUSX AI as a guest. Your trips are kept on this device."}>{user ? user.name : "Profile"}</Heading></div>
      {msg && <Notice tone={msg.tone} live>{msg.text}</Notice>}
      {user ? (
        <section className="card p-5"><h2 className="mb-4">Your details</h2>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run("name", async () => { await api("/api/auth/profile", { method: "PATCH", body: { name } }); router.refresh(); }, "Name saved."); }}><div className="min-w-56 flex-1"><Field label="Name">{(a) => <input {...a} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}</Field></div><Button type="submit" busy={busy === "name"}>Save name</Button></form>
          <div className="mt-5 flex flex-wrap gap-3">{user.admin && <LinkButton look="secondary" href="/admin">Admin dashboard</LinkButton>}<Button look="secondary" busy={busy === "out"} onClick={() => run("out", async () => { await api("/api/auth/logout", { method: "POST" });
            // A full load clears everything held in memory for the previous person.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign("/"); }, "Signed out.")}>Sign out</Button></div></section>
      ) : <section className="card p-5"><h2>Keep your trips on every device</h2><p className="mt-1 text-soft">An account is optional. You can book without one.</p><div className="mt-4 flex flex-wrap gap-3"><LinkButton href="/register">Create an account</LinkButton><LinkButton look="secondary" href="/login">Sign in</LinkButton></div></section>}
      <section className="card p-5"><h2 className="mb-1">What BUSX AI remembers</h2><p className="mb-4 text-soft">Your settings stay on this device unless you choose to save them.</p>
        <Facts items={[["Language", language(p.language ?? "en").name], ["Voice", `${p.voiceGender === "male" ? "Male" : "Female"}, ${({ "0.75": "slow", "1": "normal", "1.25": "fast", "1.6": "very fast" } as Record<string, string>)[p.speechRate] ?? "normal"} speed`], ["Text size", `${Math.round(p.textScale * 100)}%`], ["Usual routes", routes.join("; ") || "None yet"]]} />
        <div className="mt-4 divide-y divide-line border-t border-line">
          <Switch label="Save my settings with my bookings" hint={user ? "They follow you when you sign in on another device." : "They are kept with this guest profile, and move with you if you create an account."} checked={synced} onChange={(on) => run("sync", () => setSynced(on), on ? "Settings saved." : "Saved settings deleted from our server.")} disabled={busy === "sync"} />
        </div>
        <div className="mt-3 flex flex-wrap gap-3"><LinkButton look="secondary" href="/settings">Change settings</LinkButton><Button look="danger" busy={busy === "del"} onClick={() => run("del", async () => { await api("/api/user/history", { method: "DELETE" }); window.location.reload(); }, "Conversations deleted.")}>Delete my conversations</Button></div></section>
    </div>
  );
}
