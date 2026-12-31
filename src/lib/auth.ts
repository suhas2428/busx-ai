import { cookies } from "next/headers";
import type { User } from "@/generated/prisma/client";
import { db } from "./db";
import { env } from "./env";
import { sha256, token } from "./crypto";

const COOKIE = "busx_session";
const DAYS = 30;

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(t) }, include: { user: true } });
  if (!s || s.expiresAt < new Date() || s.user.suspended) return null;
  return s.user;
}

export async function startSession(userId: string) {
  const jar = await cookies();
  const old = jar.get(COOKIE)?.value;
  // A new token on every sign-in, so an old one cannot be reused.
  if (old) await db.session.deleteMany({ where: { tokenHash: sha256(old) } });
  const t = token();
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.session.create({ data: { tokenHash: sha256(t), userId, expiresAt } });
  jar.set(COOKIE, t, { httpOnly: true, sameSite: "lax", secure: env().APP_URL.startsWith("https"), path: "/", expires: expiresAt });
}

export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.session.deleteMany({ where: { tokenHash: sha256(t) } });
  jar.delete(COOKIE);
}

/** Booking never requires an account: visitors get a guest user tied to their cookie. */
export async function userOrGuest(): Promise<User> {
  const u = await currentUser();
  if (u) return u;
  const guest = await db.user.create({ data: {} });
  await startSession(guest.id);
  return guest;
}
