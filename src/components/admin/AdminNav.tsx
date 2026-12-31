"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const TABS = [["/admin", "Overview"], ["/admin/bookings", "Bookings"], ["/admin/users", "Users"], ["/admin/support", "Support"], ["/admin/providers", "Providers"], ["/admin/settings", "Settings"]];
export function AdminNav() {
  const path = usePathname();
  return <nav aria-label="Admin" className="mb-7 border-b border-line"><ul className="flex flex-wrap gap-x-2">{TABS.map(([h, l]) => <li key={h}><Link href={h} aria-current={path === h ? "page" : undefined} className="inline-flex min-h-12 items-center border-b-4 border-transparent px-3 font-semibold text-soft aria-[current]:border-accent-ink aria-[current]:text-ink">{l}</Link></li>)}</ul></nav>;
}
