import { z } from "zod";
import { matches } from "@/conversation/engine";
import { city } from "@/domain/cities";
import { minutesOfDay } from "@/domain/format";
import { BUS_TYPES, TIME_RANGES, inRange } from "@/domain/types";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { busProvider } from "@/server/bus";

const Q = z.object({
  from: z.string().refine((v) => Boolean(city(v)), "Unknown starting city."), to: z.string().refine((v) => Boolean(city(v)), "Unknown destination."), date: z.iso.date("Use a date like 2026-06-15."),
  passengers: z.coerce.number().int().min(1).max(6).default(1), time: z.enum(["early", "morning", "afternoon", "evening", "night", "any"]).default("any"),
  type: z.enum([...BUS_TYPES, "ANY"]).default("ANY"), maxFare: z.coerce.number().positive().optional(), accessible: z.enum(["true", "false"]).optional(),
}).refine((q) => q.from !== q.to, "The starting place and the destination need to be different.");
export const GET = route({ access: "public", limit: 60 }, async ({ req }) => {
  const q = Q.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) throw new AppError("INVALID_INPUT", q.error.issues[0].message, 422);
  const p = q.data, provider = busProvider();
  const all = await provider.searchTrips({ sourceId: p.from, destinationId: p.to, date: p.date, passengers: p.passengers });
  return { isDemo: provider.isDemo, trips: all.filter((t) => matches(t, p.type, { maxFarePaise: p.maxFare && p.maxFare * 100, accessible: p.accessible === "true" }) && inRange(minutesOfDay(t.departsAt), TIME_RANGES[p.time])) };
});
