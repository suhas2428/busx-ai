import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { route } from "@/lib/http";

export const GET = route({ access: "public" }, async () => {
  const u = await currentUser();
  return { user: u && { name: u.name, email: u.email, role: u.role } };
});
export const PATCH = route({ access: "user", body: z.object({ name: z.string().trim().min(2, "Enter your name.").max(80) }) }, async ({ user, body }) => {
  const u = await db.user.update({ where: { id: user.id }, data: { name: body.name } });
  return { user: { name: u.name, email: u.email, role: u.role } };
});
