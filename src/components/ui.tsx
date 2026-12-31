"use client";
import { LoaderCircle, TriangleAlert, Info, CircleCheck, FlaskConical } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";

const BTN = {
  primary: "bg-accent text-on-accent hover:brightness-110 font-bold",
  secondary: "border-2 border-edge text-ink hover:bg-raised font-semibold",
  quiet: "text-accent-ink hover:bg-tint font-semibold",
  danger: "border-2 border-bad-ink text-bad-ink hover:bg-raised font-semibold",
};
type Look = { look?: keyof typeof BTN; big?: boolean };
const cls = ({ look = "primary", big }: Look, extra = "") =>
  `inline-flex items-center justify-center gap-2.5 rounded-2xl text-center leading-tight transition-[background-color,filter,transform] active:scale-[0.98] disabled:opacity-55 disabled:active:scale-100 aria-disabled:opacity-70 ${big ? "min-h-16 px-7 py-3 text-[1.15rem]" : "min-h-12 px-5 py-2"} ${BTN[look]} ${extra}`;

export function Button({ look, big, busy, className, children, disabled, onClick, ...p }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return (
    <button type="button" {...p} disabled={disabled} aria-disabled={busy || undefined} aria-busy={busy || undefined}
      // A busy button ignores presses but stays focusable, so keyboard users keep their place.
      onClick={(e) => { if (busy) e.preventDefault(); else onClick?.(e); }} className={cls({ look, big }, className)}>
      {busy && <LoaderCircle className="size-5 animate-spin" aria-hidden />}{children}
    </button>
  );
}
export function LinkButton({ look, big, className, ...p }: ComponentProps<typeof Link> & Look) { return <Link {...p} className={cls({ look, big }, className as string)} />; }

/** Where this visit began. The first page keeps the browser's own focus order, so "Skip to content" comes first. */
const landed = typeof window === "undefined" ? "" : window.location.pathname;
let moved = false;
/** Page heading. Takes focus after navigation, so screen readers announce where the passenger is. */
export function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null), path = usePathname();
  useEffect(() => { if (path !== landed) moved = true; if (moved && document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); }, [path]);
  return <div className="mb-6"><h1 ref={ref} tabIndex={-1}>{children}</h1>{sub && <p className="mt-2 max-w-[60ch] text-soft">{sub}</p>}</div>;
}

const TONE = { info: ["text-blue-ink", Info], ok: ["text-ok-ink", CircleCheck], warn: ["text-warn-ink", TriangleAlert], bad: ["text-bad-ink", TriangleAlert], demo: ["text-warn-ink", FlaskConical] } as const;
export function Notice({ tone = "info", children, live, className = "" }: { tone?: keyof typeof TONE; children: ReactNode; live?: boolean; className?: string }) {
  const [color, Icon] = TONE[tone];
  return <div role={live ? (tone === "bad" ? "alert" : "status") : undefined} className={`flex gap-3 rounded-2xl border border-line bg-raised p-4 ${className}`}><Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden /><div className="min-w-0 flex-1">{children}</div></div>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean; className: string }) => ReactNode }) {
  const id = useId();
  const desc = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {hint && <p id={`${id}-h`} className="mb-1.5 text-[0.93rem] text-soft">{hint}</p>}
      {children({ id, "aria-describedby": desc, "aria-invalid": error ? true : undefined, className: "field" })}
      {error && <p id={`${id}-e`} className="mt-1.5 flex items-center gap-1.5 font-medium text-bad-ink"><TriangleAlert className="size-4 shrink-0" aria-hidden />{error}</p>}
    </div>
  );
}

/** One choice from a few, as large buttons. Native radios keep arrow keys and screen readers working. */
export function Choices<T extends string>({ legend, hideLegend, value, options, onChange, name }: { legend: string; hideLegend?: boolean; value: T | undefined; options: { value: T; label: ReactNode; hint?: string }[]; onChange(v: NoInfer<T>): void; name?: string }) {
  const id = useId();
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "mb-2 font-semibold"}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} className="relative flex min-h-12 items-center gap-2 rounded-2xl border-2 border-edge px-4 py-1.5 font-medium has-checked:border-accent-ink has-checked:bg-tint has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
            <input type="radio" name={name ?? id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="size-4 accent-accent" />
            <span>{o.label}{o.hint && <span className="block text-[0.88rem] font-normal text-soft">{o.hint}</span>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 flex-1"><span className="block font-semibold">{label}</span>{hint && <span id={`${id}-h`} className="block text-[0.93rem] text-soft">{hint}</span>}</label>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={hint ? `${id}-h` : undefined} disabled={disabled} onClick={() => onChange(!checked)} className={`relative flex h-11 w-20 shrink-0 items-center rounded-full border-2 px-1 transition-colors ${checked ? "border-accent-ink bg-tint" : "border-edge bg-bg"}`}>
        <span aria-hidden className={`grid size-8 place-items-center rounded-full text-[0.8rem] font-bold transition-transform ${checked ? "translate-x-8 bg-accent text-on-accent" : "bg-soft text-bg"}`}>{checked ? "On" : "Off"}</span>
      </button>
    </div>
  );
}
export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange(v: boolean): void; hint?: string }) {
  return (
    <label className="flex min-h-12 items-center gap-3 rounded-2xl border-2 border-edge px-4 py-2 has-checked:border-accent-ink has-checked:bg-tint has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-accent" />
      <span className="font-medium">{label}{hint && <span className="block text-[0.88rem] font-normal text-soft">{hint}</span>}</span>
    </label>
  );
}
export function Loading({ label }: { label: string }) {
  return <div role="status" className="grid min-h-60 place-items-center"><p className="flex items-center gap-3 text-soft"><LoaderCircle className="size-6 animate-spin text-accent-ink" aria-hidden />{label}</p></div>;
}
/** Label and value pairs, read together by screen readers. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{items.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[0.93rem] text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>;
}
