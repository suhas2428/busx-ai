import { z } from "zod";
import { mergeGuest } from "@/server/account";
import { currentUser, startSession } from "@/lib/auth";
import { hashPassword, sha256, verifyPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { rateLimit, route } from "@/lib/http";

const body = z.object({ email: z.string().trim().toLowerCase().min(1, "Enter your email address.").max(200), password: z.string().min(1, "Enter your password.").max(200) });
let decoy: Promise<string> | null = null;
export const POST = route({ access: "public", body, limit: 15 }, async ({ body }) => {
  // Limits guessing against one account from many addresses.
  const attempts = `login:${sha256(body.email).slice(0, 24)}`;
  await rateLimit(attempts, 10, 900);
  const user = await db.user.findUnique({ where: { email: body.email } });
  // Always does the slow check, so timing does not reveal which emails exist.
  const ok = await verifyPassword(body.password, user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  if (!user?.passwordHash || !ok) throw new AppError("BAD_LOGIN", "The email or password is incorrect.", 401);
  if (user.suspended) throw new AppError("SUSPENDED", "This account is suspended. Contact support.", 403);
  await db.rateLimit.deleteMany({ where: { key: attempts } });
  const guest = await currentUser();
  if (guest?.role === "GUEST") await mergeGuest(guest.id, user.id);
  await startSession(user.id);
  return { user: { name: user.name, email: user.email, role: user.role } };
});
