import { RouteProgress } from "@/components/booking/RouteProgress";
import { Header } from "@/components/shell/Header";
import { VoiceDock } from "@/components/voice/VoiceDock";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header still />
      <div className="mx-auto max-w-7xl lg:flex">
        <main id="main" className="min-w-0 flex-1 px-4 pt-5 pb-44 lg:px-8 lg:pb-16"><RouteProgress />{children}</main>
        <VoiceDock />
      </div>
    </>
  );
}
