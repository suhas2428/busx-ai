import type { Metadata } from "next";
import { SearchForm } from "@/components/search/SearchForm";
import { Heading } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { currentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { todayIn } from "@/conversation/nlu/dates";
import { frequentRoutes } from "@/server/account";

export const metadata: Metadata = { title: "Search buses" };
export default async function Page() {
  const [user, s] = await Promise.all([currentUser(), getSettings()]);
  const usual = user ? await frequentRoutes(user.id) : [];
  return <div className="max-w-3xl"><Heading sub="Fill in the form, or ask the assistant instead. Both lead to the same booking.">Search buses</Heading><SearchForm today={todayIn("Asia/Kolkata")} windowDays={s.bookingWindowDays} usual={usual.map((r) => ({ ...r, label: `${cityName(r.source)} to ${cityName(r.destination)}` }))} /></div>;
}
