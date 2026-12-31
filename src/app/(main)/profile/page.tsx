import type { Metadata } from "next";
import { Profile } from "@/components/account/Profile";
import { cityName } from "@/domain/cities";
import { currentUser } from "@/lib/auth";
import { frequentRoutes } from "@/server/account";
export const metadata: Metadata = { title: "Profile" };
export default async function Page() {
  const u = await currentUser(), member = u && u.role !== "GUEST";
  const routes = u ? await frequentRoutes(u.id) : [];
  return <Profile user={member ? { name: u.name ?? "", email: u.email ?? "", admin: u.role === "ADMIN" } : null} routes={routes.map((r) => `${cityName(r.source)} to ${cityName(r.destination)}`)} />;
}
