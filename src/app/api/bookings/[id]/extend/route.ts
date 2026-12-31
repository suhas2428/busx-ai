import { route } from "@/lib/http";
import { extendHold } from "@/server/booking/service";
export const POST = route({ access: "user", limit: 20 }, ({ user, params }) => extendHold(params.id, user.id));
