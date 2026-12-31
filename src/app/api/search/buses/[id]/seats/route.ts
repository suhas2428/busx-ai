import { route } from "@/lib/http";
import { busProvider } from "@/server/bus";
export const GET = route({ access: "public" }, async ({ params }) => ({ seats: await busProvider().getSeats(decodeURIComponent(params.id)) }));
