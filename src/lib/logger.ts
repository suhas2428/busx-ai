type Level = "info" | "warn" | "error";
const PRIVATE = /name|phone|email|text|password|token|idproof|emergency|secret|key/i;

function scrub(v: unknown, depth = 0): unknown {
  if (v instanceof Error) return { type: v.name, message: v.message, ...(process.env.NODE_ENV !== "production" && { stack: v.stack }) };
  if (!v || typeof v !== "object" || depth > 3) return v;
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, PRIVATE.test(k) ? "[private]" : scrub(x, depth + 1)]));
}

function write(level: Level, event: string, data: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === "test" && level === "info") return;
  console[level === "info" ? "log" : level](JSON.stringify({ t: new Date().toISOString(), level, event, ...(scrub(data) as object) }));
}
/** One JSON object per line. Fields that could hold passenger data are redacted by key. */
export const log = {
  info: (e: string, d?: Record<string, unknown>) => write("info", e, d),
  warn: (e: string, d?: Record<string, unknown>) => write("warn", e, d),
  error: (e: string, d?: Record<string, unknown>) => write("error", e, d),
};
