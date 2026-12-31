import type { Prisma } from "@/generated/prisma/client";
import type { BookingStatus } from "@/generated/prisma/enums";
import type { Assistance, StopPoint, Trip } from "@/domain/types";
import { db } from "@/lib/db";
import { decrypt, decryptOpt } from "@/lib/crypto";
import { notFound } from "@/lib/errors";

const include = {
  passengers: { orderBy: { position: "asc" } }, refunds: { orderBy: { createdAt: "asc" } }, cancellation: true,
  notifications: { orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.BookingInclude;
type Row = Prisma.BookingGetPayload<{ include: typeof include }>;

export interface PassengerView { seatNumber: string; name: string; age: number; gender: string | null; phone: string | null; email: string | null; hasIdProof: boolean; emergencyContact: string | null; assistance: Assistance[] }
export interface BookingView {
  id: string; reference: string; status: BookingStatus; isDemo: boolean; trip: Trip; sourceId: string; destinationId: string; travelDate: string;
  boardingPoint: StopPoint | null; droppingPoint: StopPoint | null; seats: string[]; farePaise: number; feePaise: number; totalPaise: number;
  lockExpiresAt: string | null; pnr: string | null; failureReason: string | null; createdAt: string; passengers: PassengerView[];
  refunds: { amountPaise: number; status: string; reason: string; updatedAt: string }[];
  cancellation: { chargePaise: number; refundPaise: number; createdAt: string } | null;
  notifications: { channel: string; status: string; createdAt: string }[];
  paymentMethod: string | null;
}

export function toView(b: Row): BookingView {
  return {
    id: b.id, reference: b.reference, status: b.status, isDemo: b.isDemo, trip: b.trip as unknown as Trip, sourceId: b.sourceId, destinationId: b.destinationId,
    travelDate: b.travelDate, boardingPoint: b.boardingPoint as unknown as StopPoint | null, droppingPoint: b.droppingPoint as unknown as StopPoint | null,
    seats: b.seats, farePaise: b.farePaise, feePaise: b.feePaise, totalPaise: b.totalPaise, lockExpiresAt: b.lockExpiresAt?.toISOString() ?? null,
    pnr: b.pnr, failureReason: b.failureReason, createdAt: b.createdAt.toISOString(),
    passengers: b.passengers.map((p) => ({
      seatNumber: p.seatNumber, name: decrypt(p.nameEnc), age: p.age, gender: p.gender, phone: decryptOpt(p.phoneEnc), email: decryptOpt(p.emailEnc),
      hasIdProof: Boolean(p.idProofEnc), emergencyContact: decryptOpt(p.emergencyEnc), assistance: JSON.parse(decryptOpt(p.assistanceEnc) ?? "[]"),
    })),
    refunds: b.refunds.map((r) => ({ amountPaise: r.amountPaise, status: r.status, reason: r.reason, updatedAt: r.updatedAt.toISOString() })),
    cancellation: b.cancellation && { chargePaise: b.cancellation.chargePaise, refundPaise: b.cancellation.refundPaise, createdAt: b.cancellation.createdAt.toISOString() },
    notifications: b.notifications.map((n) => ({ channel: n.channel, status: n.status, createdAt: n.createdAt.toISOString() })),
    paymentMethod: b.payments.find((p) => p.status !== "CREATED" && p.status !== "FAILED")?.method ?? null,
  };
}

/** Pass userId for anything a visitor asked for; without it the caller is trusted server code. */
export async function loadBooking(id: string, userId?: string): Promise<BookingView> {
  const b = await db.booking.findFirst({ where: { id, ...(userId && { userId }) }, include });
  if (!b) throw notFound("This booking");
  return toView(b);
}
export async function listBookings(userId: string): Promise<BookingView[]> {
  const rows = await db.booking.findMany({
    where: { userId, status: { in: ["CONFIRMED", "CANCELLED", "REFUND_PENDING", "REFUNDED", "RECONCILIATION_REQUIRED", "PROVIDER_CONFIRMATION_PENDING", "PAYMENT_VERIFIED"] } },
    include, orderBy: { departsAt: "desc" }, take: 50,
  });
  return rows.map(toView);
}
