/** Talks to our own server. Errors carry a message that can be shown as it is. */
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) { super(message); }
}
export async function api<T>(path: string, o: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { method: o.method ?? (o.body === undefined ? "GET" : "POST"), body: o.body === undefined ? undefined : JSON.stringify(o.body), headers: o.body === undefined ? undefined : { "content-type": "application/json" }, signal: o.signal ?? AbortSignal.timeout(45_000) });
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new ApiError("OFFLINE", navigator.onLine ? "The server took too long to answer. Try again." : "You are offline. Check your connection, then try again.", 0);
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(data?.error?.code ?? "INTERNAL", data?.error?.message ?? "Something went wrong. Try again.", r.status, data?.error?.details);
  return data as T;
}
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");
