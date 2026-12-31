"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, Heading, Notice } from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";

export function AuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const router = useRouter(), reg = mode === "register";
  const [v, setV] = useState({ name: "", email: "", password: "" }), [errors, setErrors] = useState<Record<string, string>>({}), [failed, setFailed] = useState(""), [busy, setBusy] = useState(false), [show, setShow] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (reg && v.name.trim().length < 2) x.name = "Enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) x.email = "Enter a valid email address.";
    if (reg ? v.password.length < 10 : !v.password) x.password = reg ? "Use at least 10 characters." : "Enter your password.";
    setErrors(x); setFailed("");
    const first = Object.keys(x)[0];
    if (first) { (e.currentTarget.elements.namedItem(first) as HTMLElement).focus(); return; }
    setBusy(true);
    try { await api(`/api/auth/${mode}`, { body: reg ? v : { email: v.email, password: v.password } }); router.push(next); router.refresh(); }
    catch (err) { setBusy(false); if (err instanceof ApiError && err.code === "INVALID_INPUT") setErrors(err.details as Record<string, string>); else setFailed(messageOf(err)); }
  }
  const input = (k: keyof typeof v, label: string, type: string, auto: string, hint?: string) => <Field label={label} hint={hint} error={errors[k]}>{(p) => <input {...p} name={k} type={type} autoComplete={auto} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  return (
    <div className="mx-auto max-w-md">
      <Heading sub={reg ? "Trips you booked as a guest on this device move into your account." : "You can also book without an account."}>{reg ? "Create an account" : "Sign in"}</Heading>
      <form onSubmit={submit} noValidate className="card grid gap-5 p-5">
        {reg && input("name", "Name", "text", "name")}
        {input("email", "Email", "email", "email")}
        {input("password", "Password", show ? "text" : "password", reg ? "new-password" : "current-password", reg ? "At least 10 characters." : undefined)}
        <label className="-mt-2 flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-5 accent-accent" />Show password</label>
        {failed && <Notice tone="bad" live>{failed}</Notice>}
        <Button type="submit" big busy={busy}>{reg ? "Create account" : "Sign in"}</Button>
      </form>
      <p className="mt-5 text-center">{reg ? "Already have an account? " : "New here? "}<Link className="link" href={`/${reg ? "login" : "register"}?next=${encodeURIComponent(next)}`}>{reg ? "Sign in" : "Create an account"}</Link></p>
    </div>
  );
}
