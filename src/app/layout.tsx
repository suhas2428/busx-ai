import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/wdth.css";
import "@fontsource-variable/anek-tamil/wdth.css";
import "@fontsource-variable/anek-telugu/wdth.css";
import "@fontsource-variable/anek-kannada/wdth.css";
import "@fontsource-variable/anek-malayalam/wdth.css";
import "@fontsource-variable/anek-bangla/wdth.css";
import "@fontsource-variable/anek-gujarati/wdth.css";
import "@fontsource-variable/anek-gurmukhi/wdth.css";
import "@fontsource-variable/anek-odia/wdth.css";
import "@fontsource-variable/noto-sans-ol-chiki";
import "@fontsource-variable/noto-sans-meetei-mayek";
import "@fontsource/noto-nastaliq-urdu/400.css";
import "@fontsource/noto-nastaliq-urdu/600.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { CSSProperties } from "react";
import { JourneyProvider } from "@/components/providers/journey";
import { PrefsProvider } from "@/components/providers/prefs";
import { Announcer, MicConsent } from "@/components/voice/Conversation";
import { PREFS_COOKIE, readPrefs } from "@/lib/prefs";
import { currentUser } from "@/lib/auth";
import { savedPreferences } from "@/server/account";

export const metadata: Metadata = {
  title: { default: "BUSX AI: book a bus with your voice", template: "%s | BUSX AI" },
  description: "Book bus tickets in India by speaking, typing or tapping, in the language you prefer.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f8fafc" }, { color: "#0b1220" }] };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  let prefs = readPrefs(jar.get(PREFS_COOKIE)?.value);
  // Settings saved to an account are used on a device that has none of its own yet.
  const user = await currentUser();
  const saved = user && (await savedPreferences(user.id));
  if (saved && !jar.has(PREFS_COOKIE)) prefs = readPrefs(encodeURIComponent(JSON.stringify({ ...prefs, ...saved.preferences, ...saved.accessibility })));
  return (
    <html lang="en" data-theme={prefs.theme} data-motion={prefs.reducedMotion ? "reduced" : "full"} style={{ "--scale": prefs.textScale } as CSSProperties}>
      <body>
        <PrefsProvider initial={prefs} initialSynced={Boolean(saved?.preferences)}><JourneyProvider>{children}<Announcer /><MicConsent /></JourneyProvider></PrefsProvider>
      </body>
    </html>
  );
}
