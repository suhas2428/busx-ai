import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import type { User } from "@/generated/prisma/client";
import { currentUser, userOrGuest } from "./auth";
import { sha256 } from "./crypto";
import { db } from "./db";
import { env } from "./env";
import { AppError } from "./errors";
import { log } from "./logger";

type Access = "public" | "guest" | "user" | "admin";
interface Options<S extends z.ZodType> {
  /** public: no session. guest: creates one if needed. user: any session. admin: role check. */
  access?: Access;
  body?: S;
  /** Requests per minute per visitor. */
  limit?: number;
  /** Server-to-server callers (webhooks, cron) prove themselves another way. */
  skipOriginCheck?: boolean;
}
interface Ctx<S extends z.ZodType> { req: NextRequest; body: z.output<S>; user: User; params: Record<string, string> }

/** Counted in Postgres so the limit holds across server instances. */
export async function rateLimit(key: string, max: number, windowSec = 60) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetsAt") VALUES (${key}, 1, now() + make_interval(secs => ${windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetsAt" < now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetsAt" = CASE WHEN "RateLimit"."resetsAt" < now() THEN EXCLUDED."resetsAt" ELSE "RateLimit"."resetsAt" END
    RETURNING "count"`;
  if (rows[0].count > max) throw new AppError("RATE_LIMITED", "Too many requests. Wait a minute, then try again.", 429);
}

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  return origin === new URL(env().APP_URL).origin || new URL(origin).host === req.headers.get("host");
}

export function route<S extends z.ZodType>(opts: Options<S>, handler: (c: Ctx<S>) => Promise<unknown>) {
  return async (req: NextRequest, extra: { params: Promise<Record<string, string>> }) => {
    const started = Date.now();
    const path = req.nextUrl.pathname;
    let status = 200;
    try {
      if (req.method !== "GET" && !opts.skipOriginCheck && !sameOrigin(req)) throw new AppError("BAD_ORIGIN", "This request came from another site.", 403);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
      await rateLimit(`${sha256(ip).slice(0, 16)}:${req.method}:${path.replace(/\/c[a-z0-9]{20,}/g, "/:id")}`, opts.limit ?? 120);

      const access = opts.access ?? "guest";
      let user: User | null = null;
      if (access === "guest") user = await userOrGuest();
      else if (access !== "public") {
        user = await currentUser();
        if (!user) throw new AppError("SIGN_IN_REQUIRED", "Sign in to continue.", 401);
        if (access === "admin" && user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Only administrators can do this.", 403);
      }

      let body: unknown;
      if (opts.body) {
        const parsed = opts.body.safeParse(await req.json().catch(() => null));
        if (!parsed.success) {
          const fields = Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message]));
          throw new AppError("INVALID_INPUT", Object.values(fields)[0] ?? "Check the details and try again.", 422, fields);
        }
        body = parsed.data;
      }
      const out = await handler({ req, body: body as z.output<S>, user: user as User, params: (await extra?.params) ?? {} });
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      const err = e instanceof AppError ? e : null;
      status = err?.status ?? 500;
      if (!err) log.error("request.failed", { path, error: e });
      return NextResponse.json(
        { error: { code: err?.code ?? "INTERNAL", message: err?.message ?? "Something went wrong on our side. Nothing was charged. Try again.", details: err?.details } },
        { status },
      );
    } finally {
      log.info("request", { path, method: req.method, status, ms: Date.now() - started });
    }
  };
}
