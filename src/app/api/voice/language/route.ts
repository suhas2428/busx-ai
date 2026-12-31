import { LANGUAGES } from "@/domain/languages";
import { route } from "@/lib/http";
import { languageSupport, speechFor } from "@/server/voice";

/** What the server can do in each language today, checked with the provider rather than assumed. */
export const GET = route({ access: "public" }, async () => {
  const support = await languageSupport();
  return { provider: (await speechFor("asr", "en"))?.name ?? null, languages: LANGUAGES.map((l) => ({ ...l, ...support.find((s) => s.code === l.code) })) };
});
