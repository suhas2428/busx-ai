import type { Channel, NotificationStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { fetchJson, tracked } from "@/lib/health";
import { formatTime, shortDate } from "@/domain/format";
import { cityName } from "@/domain/cities";
import { loadBooking } from "../booking/view";

interface Message { to: string; subject: string; text: string; vars: string[] }
interface Adapter { configured(): boolean; send(m: Message): Promise<string> }

const indian = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 ? `91${d}` : d; };

const adapters: Record<Channel, Adapter> = {
  WHATSAPP: {
    configured: () => Boolean(env().WHATSAPP_PHONE_NUMBER_ID && env().WHATSAPP_ACCESS_TOKEN),
    async send(m) {
      const e = env();
      const r = (await fetchJson(`https://graph.facebook.com/v23.0/${e.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST", headers: { authorization: `Bearer ${e.WHATSAPP_ACCESS_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to: indian(m.to), type: "template",
          template: { name: e.WHATSAPP_TEMPLATE_NAME ?? "busx_ticket", language: { code: e.WHATSAPP_TEMPLATE_LANG ?? "en" }, components: [{ type: "body", parameters: m.vars.map((text) => ({ type: "text", text })) }] },
        }),
      })) as { messages: { id: string }[] };
      return r.messages[0].id;
    },
  },
  SMS: {
    configured: () => Boolean(env().MSG91_AUTH_KEY && env().MSG91_TEMPLATE_ID),
    async send(m) {
      const e = env();
      const r = (await fetchJson("https://control.msg91.com/api/v5/flow", {
        method: "POST", headers: { authkey: e.MSG91_AUTH_KEY!, "content-type": "application/json" },
        body: JSON.stringify({ template_id: e.MSG91_TEMPLATE_ID, recipients: [{ mobiles: indian(m.to), ...Object.fromEntries(m.vars.map((v, i) => [`VAR${i + 1}`, v])) }] }),
      })) as { type: string; message: string };
      if (r.type !== "success") throw new Error(`MSG91: ${r.message}`);
      return r.message;
    },
  },
  EMAIL: {
    configured: () => Boolean(env().RESEND_API_KEY && env().EMAIL_FROM),
    async send(m) {
      const e = env();
      const r = (await fetchJson("https://api.resend.com/emails", {
        method: "POST", headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from: e.EMAIL_FROM, to: [m.to], subject: m.subject, text: m.text }),
      })) as { id: string };
      return r.id;
    },
  },
};

export const DEFAULT_TEMPLATE = {
  subject: "Your BUSX AI ticket: {route}",
  body: "Hello {name}, your bus is booked. {route}, {when}. Seats {seats}. Board at {boarding}. PNR {pnr}.",
};
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

/** Sends a ticket. Only a provider-confirmed booking can be sent. */
export async function sendTicket(bookingId: string, channel: Channel): Promise<{ status: NotificationStatus; preview?: string; to: string }> {
  const b = await loadBooking(bookingId);
  if (b.status !== "CONFIRMED") throw new AppError("NOT_CONFIRMED", "The ticket can be sent once the booking is confirmed.", 409);
  const lead = b.passengers[0];
  const to = channel === "EMAIL" ? lead.email : lead.phone;
  if (!to) throw new AppError("NO_CONTACT", channel === "EMAIL" ? "No email address was given for this booking." : "No mobile number was given for this booking.", 422);

  const tpl = (await db.notificationTemplate.findUnique({ where: { key: "ticket" } })) ?? DEFAULT_TEMPLATE;
  const v = {
    name: lead.name, route: `${cityName(b.sourceId)} to ${cityName(b.destinationId)}`, when: `${shortDate(b.travelDate)}, ${formatTime(b.boardingPoint!.time)}`,
    seats: b.seats.join(", "), boarding: b.boardingPoint!.name, pnr: b.pnr ?? b.reference,
  };
  const msg = { to, subject: fill(tpl.subject, v), text: fill(tpl.body, v), vars: [v.name, v.route, v.when, v.seats, v.boarding, v.pnr] };
  const masked = channel === "EMAIL" ? to.replace(/^(.).*(@.*)$/, "$1***$2") : `******${to.slice(-4)}`;
  const adapter = adapters[channel];

  if (!adapter.configured()) {
    if (!env().DEMO_MODE) throw new AppError("SERVICE_NOT_CONFIGURED", `${channel === "SMS" ? "SMS" : channel === "EMAIL" ? "Email" : "WhatsApp"} delivery is not set up. Download the ticket instead.`, 503);
    await db.notification.create({ data: { bookingId, channel, status: "SIMULATED" } });
    return { status: "SIMULATED", preview: msg.text, to: masked };
  }
  const n = await db.notification.create({ data: { bookingId, channel } });
  try {
    const providerId = await tracked(`notify-${channel.toLowerCase()}`, () => adapter.send(msg));
    await db.notification.update({ where: { id: n.id }, data: { status: "SENT", providerId } });
    return { status: "SENT", to: masked };
  } catch (e) {
    await db.notification.update({ where: { id: n.id }, data: { status: "FAILED", error: e instanceof Error ? e.message.slice(0, 200) : "Unknown" } });
    return { status: "FAILED", to: masked };
  }
}
export const notificationMode = () => Object.fromEntries((Object.keys(adapters) as Channel[]).map((c) => [c, adapters[c].configured() ? "live" : env().DEMO_MODE ? "demo" : "off"]));
