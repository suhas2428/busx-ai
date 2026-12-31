import { BottomNav, Header } from "@/components/shell/Header";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Header /><main id="main" className="mx-auto max-w-6xl px-4 pt-6 pb-28 md:pb-16">{children}</main><BottomNav /></>;
}
