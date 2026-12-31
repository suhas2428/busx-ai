"use client";
import { useState } from "react";
import { HoldTimer } from "@/components/booking/HoldTimer";
import { StepGate } from "@/components/booking/StepGate";
import { useJourney } from "@/components/providers/journey";
import { Button, Check, Choices, Field, Heading, Notice } from "@/components/ui";
import { ASSISTANCE_LABEL } from "@/domain/format";
import { ASSISTANCE, type Assistance, type PassengerInput } from "@/domain/types";
import type { Journey } from "@/server/conversation";

export default function Page() {
  return <StepGate steps={["PASSENGER", "CONFIRM_PASSENGER", "ASSISTANCE"]} back={{ label: "Change passenger details", target: "details" }}>{(j) => <><HoldTimer bookingId={j.context.bookingId!} until={j.view.booking!.lockExpiresAt!} /><Form j={j} key={JSON.stringify(j.context.passengers)} /></>}</StepGate>;
}
type Draft = Record<"name" | "age" | "phone" | "email" | "idProof" | "emergencyContact", string> & { gender?: "male" | "female" | "other" };
const start = (p?: PassengerInput): Draft => ({ name: p?.name ?? "", age: p?.age ? String(p.age) : "", phone: p?.phone ?? "", email: p?.email ?? "", idProof: p?.idProof ?? "", emergencyContact: p?.emergencyContact ?? "", gender: p?.gender });
const digits = (v: string) => v.replace(/\D/g, "").replace(/^(?:0|91)(?=\d{10}$)/, "");

/** The assistant fills these fields as it hears them. Typing here is just another way to answer. */
function Form({ j }: { j: Journey }) {
  const { act, busy } = useJourney(), c = j.context, trip = j.view.trip!;
  const [list, setList] = useState(() => c.selectedSeats.map((_, i) => start(c.passengers[i]))), [help, setHelp] = useState<Assistance[]>(c.passengers[0]?.assistance ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({}), [failed, setFailed] = useState("");
  const set = (i: number, k: keyof Draft, v: string) => setList(list.map((p, x) => (x === i ? { ...p, [k]: v } : p)));
  const ladies = c.selectedSeats.map((n) => j.view.seats?.find((s) => s.number === n)?.ladiesOnly ?? false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const x: Record<string, string> = {};
    list.forEach((p, i) => {
      if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]+$/u.test(p.name.trim())) x[`name${i}`] = "Enter the name as it is on the passenger's ID, using letters only.";
      if (!/^\d+$/.test(p.age) || +p.age < 1 || +p.age > 120) x[`age${i}`] = "Enter an age from 1 to 120.";
      if ((trip.requires.gender || ladies[i]) && !p.gender) x[`gender${i}`] = "Choose one.";
      if (ladies[i] && p.gender && p.gender !== "female") x[`gender${i}`] = `Seat ${c.selectedSeats[i]} is reserved for women. Choose another seat for this passenger.`;
      if (i === 0 && !/^[6-9]\d{9}$/.test(digits(p.phone))) x.phone0 = "Enter a 10-digit Indian mobile number.";
      if (i === 0 && p.email && !/^\S+@\S+\.\S+$/.test(p.email)) x.email0 = "Enter a full email address, or leave this empty.";
      if (trip.requires.idProof && p.idProof.trim().length < 4) x[`idProof${i}`] = "Enter the ID number the operator asks for.";
      if (i === 0 && p.emergencyContact && !/^[6-9]\d{9}$/.test(digits(p.emergencyContact))) x.emergencyContact0 = "Enter a 10-digit mobile number, or leave this empty.";
    });
    setErrors(x); setFailed("");
    const first = Object.keys(x)[0];
    if (first) { const el = e.currentTarget.elements.namedItem(first); (el instanceof RadioNodeList ? (el[0] as HTMLElement) : (el as HTMLElement | null))?.focus(); return; }
    const r = await act({ type: "setPassengers", passengers: list.map((p, i) => ({ name: p.name.trim(), age: +p.age, gender: p.gender, ...(i === 0 && { phone: digits(p.phone), email: p.email || undefined, emergencyContact: digits(p.emergencyContact) || undefined, assistance: help }), idProof: p.idProof || undefined })) });
    if (r?.reply.step === "PASSENGER") setFailed(r.reply.text);
  }
  return (
    <form onSubmit={submit} noValidate className="max-w-3xl">
      <Heading sub="Speak the details one at a time, or fill in the form.">Who is travelling?</Heading>
      <div className="grid gap-5">
        {list.map((p, i) => (
          <fieldset key={i} className="card grid gap-5 p-5">
            <legend className="float-left w-full text-[1.2rem] font-bold">Passenger {i + 1}, seat {c.selectedSeats[i]}</legend>
            <div className="grid gap-5 sm:grid-cols-[1fr_8rem]">
              <Field label="Full name" error={errors[`name${i}`]}>{(a) => <input {...a} name={`name${i}`} autoComplete={i ? "off" : "name"} value={p.name} onChange={(e) => set(i, "name", e.target.value)} />}</Field>
              <Field label="Age" error={errors[`age${i}`]}>{(a) => <input {...a} name={`age${i}`} inputMode="numeric" maxLength={3} value={p.age} onChange={(e) => set(i, "age", e.target.value.replace(/\D/g, ""))} />}</Field>
            </div>
            {(trip.requires.gender || ladies[i]) && <div><Choices name={`gender${i}`} legend={ladies[i] ? "Gender (this seat is reserved for women)" : "Gender (the operator uses this for seating)"} value={p.gender} onChange={(v) => set(i, "gender", v)} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} />{errors[`gender${i}`] && <p className="mt-1.5 font-medium text-bad-ink">{errors[`gender${i}`]}</p>}</div>}
            {i === 0 && <Field label="Mobile number" hint="Your ticket is sent here." error={errors.phone0}>{(a) => <input {...a} name="phone0" type="tel" autoComplete="tel" value={p.phone} onChange={(e) => set(i, "phone", e.target.value)} />}</Field>}
            {trip.requires.idProof && <Field label="Government ID number" hint="This operator asks for it. It is stored encrypted and is not printed on your ticket." error={errors[`idProof${i}`]}>{(a) => <input {...a} name={`idProof${i}`} autoComplete="off" value={p.idProof} onChange={(e) => set(i, "idProof", e.target.value)} />}</Field>}
            {i === 0 && <details><summary className="link inline-flex min-h-12 items-center">Add an email or emergency contact (optional)</summary><div className="grid gap-5 pt-2 sm:grid-cols-2"><Field label="Email" error={errors.email0}>{(a) => <input {...a} name="email0" type="email" autoComplete="email" value={p.email} onChange={(e) => set(i, "email", e.target.value)} />}</Field><Field label="Emergency contact number" error={errors.emergencyContact0}>{(a) => <input {...a} name="emergencyContact0" type="tel" value={p.emergencyContact} onChange={(e) => set(i, "emergencyContact", e.target.value)} />}</Field></div></details>}
          </fieldset>
        ))}
        <fieldset className="card p-5">
          <legend className="float-left w-full text-[1.2rem] font-bold">Travel assistance (optional)</legend>
          <p className="clear-both mb-4 text-soft">You don't have to tell us about a disability. Anything you choose is passed to the bus operator so they can prepare. BUSX AI cannot promise it on their behalf.</p>
          <div className="grid gap-2 sm:grid-cols-2">{ASSISTANCE.map((a) => <Check key={a} label={ASSISTANCE_LABEL[a]} checked={help.includes(a)} onChange={(v) => setHelp(v ? [...help, a] : help.filter((x) => x !== a))} />)}</div>
        </fieldset>
        {Object.keys(errors).length > 0 && <Notice tone="bad" live>Check {Object.keys(errors).length === 1 ? "the highlighted field" : `the ${Object.keys(errors).length} highlighted fields`}.</Notice>}
        {failed && <Notice tone="bad" live>{failed}</Notice>}
        <Button type="submit" big busy={busy}>Continue to review</Button>
      </div>
    </form>
  );
}
