import { route } from "@/lib/http";
import { busProvider } from "@/server/bus";
export const GET = route({ access: "public" }, async ({ req }) => {
  const cities = await busProvider().searchCities((req.nextUrl.searchParams.get("q") ?? "").slice(0, 60));
  return { cities: cities.map(({ id, name, state }) => ({ id, name, state })) };
});
