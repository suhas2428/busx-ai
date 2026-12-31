import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { maintenance } from "@/server/booking/service";
import { recheck } from "@/server/voice/whisper";
export const maxDuration = 300;
const run = route({ access: "public", skipOriginCheck: true, limit: 10 }, async ({ req }) => {
  const s = env().CRON_SECRET;
  if (!s || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${s}`)) throw new AppError("FORBIDDEN", "Not allowed.", 403);
  await recheck().catch(() => undefined);
  return maintenance();
});
export const POST = run;
/** Some schedulers can only send GET. The secret is still required. */
export const GET = run;
