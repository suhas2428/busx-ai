import { endSession } from "@/lib/auth";
import { route } from "@/lib/http";
export const POST = route({ access: "public" }, async () => { await endSession(); });
