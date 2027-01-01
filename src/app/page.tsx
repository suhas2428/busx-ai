import { Home } from "@/components/home/Home";
import { BottomNav, Header } from "@/components/shell/Header";
import { VoiceDock } from "@/components/voice/VoiceDock";
import { todayIn } from "@/conversation/nlu/dates";
import { currentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { frequentRoutes } from "@/server/account";
import { demoMode } from "@/server/mode";

export default async function Page() {
  const [user, s] = await Promise.all([currentUser(), getSettings()]);
  const usual = user ? await frequentRoutes(user.id) : [];
  return (
    <>
      <Header still />
      <main id="main" className="pb-64 md:pb-48"><Home demo={demoMode()} today={todayIn("Asia/Kolkata")} windowDays={s.bookingWindowDays} usual={usual} /></main>
      <VoiceDock float />
      <BottomNav />
    </>
  );
}
