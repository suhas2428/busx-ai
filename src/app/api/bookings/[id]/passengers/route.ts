import { z } from "zod";
import { route } from "@/lib/http";
import { setPassengers } from "@/server/booking/service";
import type { PassengerInput } from "@/domain/types";
/** Field rules depend on the seat and the operator, so the service checks each one. */
const body = z.object({ passengers: z.array(z.record(z.string(), z.unknown())).min(1).max(6) });
export const PUT = route({ access: "user", body, limit: 30 }, async ({ user, params, body }) => { await setPassengers(params.id, user.id, body.passengers as PassengerInput[]); });
