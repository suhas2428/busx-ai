import "server-only";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { loadBooking, type BookingView } from "./booking/view";

/** A booking for its owner. Anyone else gets the ordinary "not found" page. */
export async function ownBooking(params: Promise<{ id: string }>): Promise<BookingView> {
  const user = await currentUser();
  if (!user) notFound();
  try { return await loadBooking((await params).id, user.id); } catch (e) { if (e instanceof AppError) notFound(); throw e; }
}
export async function admin() {
  const u = await currentUser();
  if (!u || u.role === "GUEST") redirect("/login?next=/admin");
  if (u.role !== "ADMIN") notFound();
  return u;
}
