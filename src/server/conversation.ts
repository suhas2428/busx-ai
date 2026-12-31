import "server-only";
import { ConversationManager, type EngineDeps } from "@/conversation/engine";
import { newContext, stepOf, type Action, type BookingContext, type Reply, type Step } from "@/conversation/context";
import { understand } from "@/conversation/nlu";
import { todayIn } from "@/conversation/nlu/dates";
import { PHRASES } from "@/conversation/phrases";
import type { SeatInfo, Trip } from "@/domain/types";
import type { LanguageCode } from "@/domain/languages";
import type { Conversation } from "@/generated/prisma/client";
import { decrypt, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/logger";
import { getSettings } from "@/lib/settings";
import * as svc from "./booking/service";
import { loadBooking, type BookingView } from "./booking/view";
import { busProvider } from "./bus";
import { translate, translationAvailable } from "./voice";

export interface JourneyView { trips?: Trip[]; trip?: Trip; seats?: SeatInfo[]; booking?: BookingView }
export interface Journey { id: string; version: number; context: BookingContext; reply: Reply; view: JourneyView; messages?: { role: string; text: string }[] }

const PRIVATE: Step[] = ["PASSENGER", "CONFIRM_PASSENGER", "SUMMARY"];
const open = (c: Conversation): BookingContext => ({ ...newContext(), ...JSON.parse(decrypt((c.context as { enc: string }).enc)) });

async function deps(userId: string, conv: Conversation, c: BookingContext, tz: string): Promise<EngineDeps> {
  const today = todayIn(tz);
  const settings = await getSettings();
  return {
    today, windowDays: settings.bookingWindowDays,
    understand: (text, step, ctx) => understand({ text, step, lang: ctx.language, today }),
    search: (q) => busProvider().searchTrips(q), getTrip: (id) => busProvider().getTrip(id), getSeats: (id) => busProvider().getSeats(id),
    selectTrip: (tripId) => svc.selectTrip({ userId, conversationId: conv.id, tripId, language: c.language }),
    setPoints: (b, x, y) => svc.setPoints(b, userId, x, y), hold: (b, seats) => svc.lockSeats(b, userId, seats), release: (b) => svc.abandon(b, userId),
    savePassengers: (b, p) => svc.setPassengers(b, userId, p), booking: (id) => loadBooking(id, userId),
    async upcoming() {
      const b = await db.booking.findFirst({ where: { userId, status: "CONFIRMED", departsAt: { gt: new Date() } }, orderBy: { departsAt: "asc" }, select: { id: true } });
      return b && loadBooking(b.id, userId);
    },
    cancelQuote: (id) => svc.quoteCancellation(id, userId), cancel: (id, r) => svc.cancelBooking(id, userId, r, "Cancelled by voice or chat"),
  };
}

/** Data the current screen needs, always read fresh from the provider and database. */
async function view(c: BookingContext, userId: string): Promise<JourneyView> {
  const step = stepOf(c), p = busProvider();
  const v: JourneyView = {};
  if (step === "RESULTS" && c.searched) {
    const all = await p.searchTrips({ sourceId: c.source!, destinationId: c.destination!, date: c.travelDate!, passengers: c.passengerCount! });
    v.trips = c.order.flatMap((id) => all.find((t) => t.id === id) ?? []);
  }
  if (c.selectedBusId && step !== "DONE") {
    const [trip, seats] = await Promise.all([p.getTrip(c.selectedBusId), p.getSeats(c.selectedBusId)]);
    v.trip = trip ?? undefined;
    // This visitor's own held seats are theirs to change, not "locked".
    v.seats = seats.map((s) => (c.seatsHeld && c.selectedSeats.includes(s.number) ? { ...s, state: "available" } : s));
  }
  if (c.bookingId) v.booking = await loadBooking(c.bookingId, userId).catch(() => undefined);
  return v;
}

/** Languages without built-in phrases are translated; if that fails the English text is kept and marked as English. */
async function localise(r: Reply): Promise<Reply> {
  if (PHRASES[r.textLang]) return r;
  const lang = r.textLang;
  if (translationAvailable()) {
    try {
      const [text, ...labels] = await Promise.all([r.text, ...r.chips.map((c) => c.label)].map((t) => translate(t, "en", lang)));
      return { ...r, text, chips: r.chips.map((c, i) => ({ ...c, label: labels[i] })) };
    } catch (e) { log.warn("conversation.translate_failed", { lang, error: e }); }
  }
  return { ...r, textLang: "en" };
}

async function find(userId: string) {
  return db.conversation.findFirst({ where: { userId, active: true }, orderBy: { updatedAt: "desc" } });
}

export async function openJourney(userId: string, tz: string, language?: LanguageCode, greet = false): Promise<Journey> {
  let conv = await find(userId);
  if (!conv) {
    const saved = await db.userPreferences.findUnique({ where: { userId } });
    const c = newContext((language ?? saved?.language ?? "en") as LanguageCode, Boolean(language ?? saved));
    conv = await db.conversation.create({ data: { userId, language: c.language, context: { enc: encrypt(JSON.stringify(c)) } } });
  }
  const c = open(conv);
  const m = new ConversationManager(c, await deps(userId, conv, c, tz));
  const step = stepOf(c);
  const reply = await localise(greet && (step === "LANGUAGE" || step === "START") ? await m.open() : await m.handle({ type: "command", name: "refresh" }));
  await save(conv, c, [{ role: "assistant", text: PRIVATE.includes(reply.step) ? "[Private details]" : reply.text }]);
  const messages = await db.conversationMessage.findMany({ where: { conversationId: conv.id }, orderBy: { createdAt: "desc" }, take: 30, select: { role: true, text: true } });
  return { id: conv.id, version: conv.version + 1, context: c, reply, view: await view(c, userId), messages: messages.reverse() };
}

export async function converse(userId: string, a: Action, tz: string): Promise<Journey> {
  const conv = (await find(userId)) ?? (await db.conversation.create({ data: { userId, context: { enc: encrypt(JSON.stringify(newContext())) } } }));
  const c = open(conv);
  const before = stepOf(c);
  const reply = await localise(await new ConversationManager(c, await deps(userId, conv, c, tz)).handle(a));
  await save(conv, c, [
    ...(a.type === "text" ? [{ role: "user", text: PRIVATE.includes(before) ? "[Private details]" : a.text }] : []),
    { role: "assistant", text: PRIVATE.includes(reply.step) || PRIVATE.includes(before) ? "[Private details]" : reply.text },
  ]);
  return { id: conv.id, version: conv.version + 1, context: c, reply, view: await view(c, userId) };
}

async function save(conv: Conversation, c: BookingContext, messages: { role: string; text: string }[]) {
  const r = await db.conversation.updateMany({ where: { id: conv.id, version: conv.version }, data: { context: { enc: encrypt(JSON.stringify(c)) }, language: c.language, version: { increment: 1 } } });
  if (!r.count) throw new AppError("CONVERSATION_BUSY", "The last step was still finishing. Try that again.", 409);
  const now = Date.now();
  await db.conversationMessage.createMany({ data: messages.map((m, i) => ({ ...m, conversationId: conv.id, createdAt: new Date(now + i) })) });
}
