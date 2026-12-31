import type { Metadata } from "next";
import { AuthForm } from "@/components/account/AuthForm";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  // Only paths on this site, so a link cannot send someone elsewhere after signing in.
  return <AuthForm mode="login" next={typeof next === "string" && /^\/(?![\/\\])/.test(next) ? next : "/profile"} />;
}
