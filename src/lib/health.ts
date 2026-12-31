import { db } from "./db";
import { AppError } from "./errors";
import { log } from "./logger";

/** Runs an outside call, times it, and records the result for the admin health panel. */
export async function tracked<T>(service: string, fn: () => Promise<T>): Promise<T> {
  const t = Date.now();
  const save = (ok: boolean, lastError: string | null) =>
    db.serviceHealth.upsert({
      where: { service },
      create: { service, ok, latencyMs: Date.now() - t, lastError, successes: ok ? 1 : 0, failures: ok ? 0 : 1 },
      update: { ok, latencyMs: Date.now() - t, checkedAt: new Date(), ...(ok ? { successes: { increment: 1 } } : { failures: { increment: 1 }, lastError }) },
    }).catch(() => undefined);
  try {
    const r = await fn();
    void save(true, null);
    return r;
  } catch (e) {
    // "Seat already taken" is a normal answer, not an outage.
    if (e instanceof AppError && e.status < 500) { void save(true, null); throw e; }
    log.error("service.failed", { service, error: e });
    void save(false, e instanceof Error ? e.message.slice(0, 300) : "Unknown error");
    throw e;
  }
}

export async function fetchJson(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<unknown> {
  const { timeoutMs = 12_000, ...rest } = init;
  const r = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${new URL(url).host} returned ${r.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
