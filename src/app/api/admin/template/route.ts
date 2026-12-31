import { z } from "zod";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { audit } from "@/server/admin";
const KNOWN = ["name", "route", "when", "seats", "boarding", "pnr"];
const text = (max: number) => z.string().trim().min(5, "Write the message.").max(max).refine((v) => [...v.matchAll(/\{(\w+)\}/g)].every((m) => KNOWN.includes(m[1])), `Only these blanks can be used: ${KNOWN.map((k) => `{${k}}`).join(", ")}.`);
export const PUT = route({ access: "admin", body: z.object({ subject: text(150), body: text(600) }) }, async ({ user, body }) => {
  await db.notificationTemplate.upsert({ where: { key: "ticket" }, create: { key: "ticket", ...body }, update: body });
  await audit(user.id, "template.update", "ticket");
});
