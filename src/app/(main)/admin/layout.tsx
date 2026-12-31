import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/AdminNav";
import { Heading } from "@/components/ui";
import { admin } from "@/server/page";
export const metadata: Metadata = { title: "Admin" };
export default async function Layout({ children }: { children: React.ReactNode }) { await admin(); return <><Heading>Admin dashboard</Heading><AdminNav />{children}</>; }
