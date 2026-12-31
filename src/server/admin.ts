import "server-only";
import type { BookingStatus } from "@/generated/prisma/enums";
import { cityName } from "@/domain/cities";
import { language } from "@/domain/languages";
import { decrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { busProvider } from "./bus";
import { DEFAULT_TEMPLATE, notificationMode } from "./notifications";
import { paymentGateway } from "./payments";
import { voiceProvider } from "./voice";
import { whisperReady } from "./voice/whisper";

const attempt = <T,>(f: () => T): T | null => { try { return f(); } catch { return null; } };

/** Totals only. No passenger details are loaded for this page. */
export async function overview(days = 30) {
  const since = new Date(Date.now() - days * 864e5);
  const [byStatus, revenue, refunds, routes, languages, notifications, payments, daily, support] = await Promise.all([
    db.booking.groupBy({ by: ["status"], where: { createdAt: { gt: since } }, _count: { _all: true } }),
    db.booking.aggregate({ where: { createdAt: { gt: since }, status: "CONFIRMED" }, _sum: { totalPaise: true, feePaise: true } }),
    db.refund.groupBy({ by: ["status"], where: { createdAt: { gt: since } }, _count: { _all: true }, _sum: { amountPaise: true } }),
    db.booking.groupBy({ by: ["sourceId", "destinationId"], where: { createdAt: { gt: since }, status: "CONFIRMED" }, _count: { _all: true }, orderBy: { _count: { id: "desc" } }, take: 6 }),
    db.conversation.groupBy({ by: ["language"], where: { createdAt: { gt: since } }, _count: { _all: true }, orderBy: { _count: { id: "desc" } }, take: 8 }),
    db.notification.groupBy({ by: ["channel", "status"], where: { createdAt: { gt: since } }, _count: { _all: true } }),
    db.payment.groupBy({ by: ["status"], where: { createdAt: { gt: since } }, _count: { _all: true } }),
    db.$queryRaw<{ day: string; count: number }[]>`SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, count(*)::int AS count FROM "Booking" WHERE "status" = 'CONFIRMED' AND "createdAt" > ${new Date(Date.now() - 14 * 864e5)} GROUP BY 1 ORDER BY 1`,
    db.supportRequest.count({ where: { status: { not: "RESOLVED" } } }),
  ]);
  const n = (...s: BookingStatus[]) => byStatus.filter((x) => s.includes(x.status)).reduce((a, x) => a + x._count._all, 0);
  return {
    days, confirmed: n("CONFIRMED"), cancelled: n("CANCELLED", "REFUND_PENDING", "REFUNDED"), needsAttention: n("RECONCILIATION_REQUIRED", "PROVIDER_CONFIRMATION_PENDING"), notCompleted: n("FAILED", "EXPIRED"),
    revenuePaise: revenue._sum.totalPaise ?? 0, feePaise: revenue._sum.feePaise ?? 0, openSupport: support,
    refunds: refunds.map((r) => ({ status: r.status, count: r._count._all, amountPaise: r._sum.amountPaise ?? 0 })),
    routes: routes.map((r) => ({ label: `${cityName(r.sourceId)} to ${cityName(r.destinationId)}`, count: r._count._all })),
    languages: languages.map((l) => ({ label: language(l.language).name, count: l._count._all })),
    notifications: notifications.map((x) => ({ channel: x.channel, status: x.status, count: x._count._all })),
    payments: payments.map((x) => ({ label: x.status, count: x._count._all })),
    daily,
  };
}

/** Which outside services are live, simulated or missing, with their recent record. */
export async function services() {
  const health = await db.serviceHealth.findMany({ orderBy: { service: "asc" } });
  const e = env(), mode = (live: boolean) => (live ? "live" : e.DEMO_MODE ? "demo" : "off");
  const bus = attempt(busProvider), pay = attempt(paymentGateway);
  const n = notificationMode();
  return {
    configured: [
      { name: "Bus inventory", mode: bus ? (bus.isDemo ? "demo" : "live") : "off", needs: "BUS_PROVIDER_URL, BUS_PROVIDER_API_KEY" },
      { name: "Payments", mode: pay ? (pay.isDemo ? "demo" : "live") : "off", needs: "RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET" },
      { name: "Voice (Whisper, Vercel AI Gateway)", mode: whisperReady() ? "live" : "browser", needs: "AI_GATEWAY_API_KEY, or a Vercel deployment with AI Gateway credit" },
      { name: "Voice and translation (BHASHINI)", mode: voiceProvider() ? "live" : "browser", needs: "BHASHINI_USER_ID, BHASHINI_API_KEY, BHASHINI_PIPELINE_ID" },
      { name: "Language understanding (Claude)", mode: e.ANTHROPIC_API_KEY ? "live" : "rules", needs: "ANTHROPIC_API_KEY" },
      { name: "WhatsApp", mode: n.WHATSAPP ?? mode(false), needs: "WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN" },
      { name: "SMS", mode: n.SMS ?? mode(false), needs: "MSG91_AUTH_KEY, MSG91_TEMPLATE_ID" },
      { name: "Email", mode: n.EMAIL ?? mode(false), needs: "RESEND_API_KEY, EMAIL_FROM" },
    ],
    health: health.map((h) => ({ service: h.service, ok: h.ok, latencyMs: h.latencyMs, successes: h.successes, failures: h.failures, checkedAt: h.checkedAt.toISOString(), lastError: h.ok ? null : h.lastError })),
  };
}

/** Bookings without names, phone numbers or seats: staff rarely need them to resolve a payment. */
export async function bookings(q: string, status?: BookingStatus) {
  const rows = await db.booking.findMany({
    where: { ...(q && { OR: [{ reference: { contains: q.toUpperCase() } }, { pnr: { contains: q.toUpperCase() } }] }), ...(status && { status }), NOT: { status: { in: ["SEARCHING", "BUS_SELECTED"] } } },
    orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, reference: true, status: true, sourceId: true, destinationId: true, travelDate: true, totalPaise: true, failureReason: true, isDemo: true, events: { orderBy: { createdAt: "asc" }, select: { to: true, note: true, createdAt: true } } },
  });
  return rows.map((b) => ({ ...b, route: `${cityName(b.sourceId)} to ${cityName(b.destinationId)}`, events: b.events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })) }));
}

export async function users(q: string) {
  const rows = await db.user.findMany({
    where: { role: { not: "GUEST" }, ...(q && { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }) },
    orderBy: { createdAt: "desc" }, take: 50, select: { id: true, name: true, email: true, role: true, suspended: true, createdAt: true, _count: { select: { bookings: true } } },
  });
  return rows.map((u) => ({ id: u.id, name: u.name ?? "", email: u.email ?? "", role: u.role, suspended: u.suspended, bookings: u._count.bookings, createdAt: u.createdAt.toISOString() }));
}

export async function supportRequests() {
  const rows = await db.supportRequest.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 50, include: { user: { select: { email: true } } } });
  return rows.map((r) => ({ id: r.id, subject: r.subject, message: decrypt(r.messageEnc), bookingRef: r.bookingRef, status: r.status, email: r.user.email, createdAt: r.createdAt.toISOString() }));
}

export const ticketTemplate = async () => (await db.notificationTemplate.findUnique({ where: { key: "ticket" }, select: { subject: true, body: true } })) ?? DEFAULT_TEMPLATE;
export const audit = (actorId: string, action: string, target?: string) => db.auditLog.create({ data: { actorId, action, target } });
