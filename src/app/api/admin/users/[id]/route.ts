import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { audit } from "@/server/admin";
export const PATCH = route({ access: "admin", body: z.object({ suspended: z.boolean() }) }, async ({ user, params, body }) => {
  if (params.id === user.id) throw new AppError("SELF", "You cannot suspend your own account.", 409);
  await db.user.update({ where: { id: params.id }, data: { suspended: body.suspended } });
  if (body.suspended) await db.session.deleteMany({ where: { userId: params.id } });
  await audit(user.id, body.suspended ? "user.suspend" : "user.restore", params.id);
});
