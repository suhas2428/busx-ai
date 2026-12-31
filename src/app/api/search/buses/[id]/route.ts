import { notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { busProvider } from "@/server/bus";
export const GET = route({ access: "public" }, async ({ params }) => {
  const trip = await busProvider().getTrip(decodeURIComponent(params.id));
  if (!trip) throw notFound("That bus");
  return { trip };
});
