import { route } from "@/lib/http";
import { overview, services } from "@/server/admin";
export const GET = route({ access: "admin" }, async () => ({ overview: await overview(), services: await services() }));
