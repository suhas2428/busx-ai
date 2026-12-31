import { z } from "zod";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { audit } from "@/server/admin";
export const PATCH = route({ access: "admin", body: z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]) }) }, async ({ user, params, body }) => {
  await db.supportRequest.update({ where: { id: params.id }, data: { status: body.status } });
  await audit(user.id, `support.${body.status.toLowerCase()}`, params.id);
});
