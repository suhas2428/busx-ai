import { z } from "zod";
import { currentUser, startSession } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";

const body = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80), email: z.email("Enter a valid email address.").trim().toLowerCase(),
  password: z.string().min(10, "Use at least 10 characters.").max(200),
});
export const POST = route({ access: "public", body, limit: 10 }, async ({ body }) => {
  if (await db.user.findUnique({ where: { email: body.email } })) throw new AppError("EMAIL_IN_USE", "An account with this email already exists. Sign in instead.", 409, { email: "Already registered" });
  const data = { name: body.name, email: body.email, passwordHash: await hashPassword(body.password), role: "USER" as const };
  // A visitor who already booked as a guest keeps those bookings.
  const guest = await currentUser();
  const user = guest?.role === "GUEST" ? await db.user.update({ where: { id: guest.id }, data }) : await db.user.create({ data });
  await startSession(user.id);
  return { user: { name: user.name, email: user.email, role: user.role } };
});
