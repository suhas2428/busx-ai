import { z } from "zod";
import { route } from "@/lib/http";
import { lockSeats, setPoints } from "@/server/booking/service";
const body = z.object({ boardingPointId: z.string(), droppingPointId: z.string(), seats: z.array(z.string().max(5)).min(1).max(6) });
export const POST = route({ access: "user", body, limit: 30 }, async ({ user, params, body }) => {
  await setPoints(params.id, user.id, body.boardingPointId, body.droppingPointId);
  return lockSeats(params.id, user.id, body.seats);
});
