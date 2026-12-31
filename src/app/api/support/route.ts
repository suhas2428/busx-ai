import { z } from "zod";
import { encrypt, reference } from "@/lib/crypto";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
const body = z.object({ subject: z.string().trim().min(3, "Say briefly what this is about.").max(120), message: z.string().trim().min(10, "Describe the problem in a sentence or two.").max(2000), bookingRef: z.string().trim().max(20).optional() });
export const POST = route({ access: "guest", body, limit: 5 }, async ({ user, body }) => {
  const id = reference("SR");
  await db.supportRequest.create({ data: { id, userId: user.id, subject: body.subject, messageEnc: encrypt(body.message), bookingRef: body.bookingRef || null } });
  return { id };
});
