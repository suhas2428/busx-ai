import { z } from "zod";
import { ActionSchema } from "@/conversation/context";
import { LANGUAGE_CODES } from "@/domain/languages";
import { route } from "@/lib/http";
import { converse, openJourney } from "@/server/conversation";

export const maxDuration = 30;
const tz = z.string().max(60).default("Asia/Kolkata");
/** An empty action opens or resumes the journey. Every other request is one step of it. */
const body = z.object({ tz, action: ActionSchema.optional(), language: z.enum(LANGUAGE_CODES).optional(), greet: z.boolean().default(false) });
export const POST = route({ access: "guest", body, limit: 90 }, ({ user, body }) =>
  body.action ? converse(user.id, body.action, body.tz) : openJourney(user.id, body.tz, body.language, body.greet));
