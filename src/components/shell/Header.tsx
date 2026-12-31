"use client";
import { Accessibility, CircleHelp, Globe, Mic, Search, TicketCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { usePrefs } from "@/components/providers/prefs";
import { language } from "@/domain/languages";

export const NAV = [
  { href: "/assistant", label: "Assistant", Icon: Mic }, { href: "/search", label: "Search", Icon: Search }, { href: "/bookings", label: "My trips", Icon: TicketCheck },
  { href: "/help", label: "Help", Icon: CircleHelp }, { href: "/profile", label: "Profile", Icon: UserRound },
];
const here = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** On phones the booking screens let the header scroll away, because the assistant already holds the bottom edge. */
export function Header({ still }: { still?: boolean }) {
  const path = usePathname(), { prefs } = usePrefs();
  const l = language(prefs.language ?? "en");
  return (
    <header className={`no-print top-0 z-40 border-b border-line bg-bg ${still ? "lg:sticky" : "sticky"}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:px-4 focus:py-3 focus:text-on-accent">Skip to content</a>
      <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-2 px-4">
        <Link href="/" aria-label="BUSX AI home" className="mr-auto inline-flex min-h-12 items-center"><Logo /></Link>
        <nav aria-label="Main" className="hidden md:block"><ul className="flex">{NAV.map((n) => <li key={n.href}><Link href={n.href} aria-current={here(path, n.href) ? "page" : undefined} className="inline-flex min-h-12 items-center rounded-xl px-3 font-semibold hover:bg-raised aria-[current]:text-accent-ink aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-8">{n.label}</Link></li>)}</ul></nav>
        <Link href="/language" aria-label={`Language: ${l.name}. Change`} className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-2.5 font-semibold hover:bg-raised"><Globe className="size-5" aria-hidden /><span lang={l.code} className="max-sm:sr-only">{l.native}</span></Link>
        <Link href="/settings" aria-label="Accessibility and voice settings" className="grid size-12 place-items-center rounded-xl hover:bg-raised"><Accessibility className="size-6" aria-hidden /></Link>
      </div>
    </header>
  );
}
export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">{NAV.map(({ href, label, Icon }) => <li key={href}><Link href={href} aria-current={here(path, href) ? "page" : undefined} className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8rem] font-semibold text-soft aria-[current]:text-accent-ink"><Icon className="size-6" aria-hidden /><span>{label}</span></Link></li>)}</ul>
    </nav>
  );
}
