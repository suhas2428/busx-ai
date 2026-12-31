import { cityName } from "@/domain/cities";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
/** Routes in this server's own catalogue. A live partner answers searches directly. */
export const GET = route({ access: "public" }, async ({ req }) => {
  const from = req.nextUrl.searchParams.get("from") ?? undefined;
  const rows = await db.route.findMany({ where: { sourceId: from }, orderBy: { id: "asc" } });
  return { routes: rows.map((r) => ({ from: r.sourceId, fromName: cityName(r.sourceId), to: r.destinationId, toName: cityName(r.destinationId), distanceKm: r.distanceKm })) };
});
