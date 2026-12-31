import { env } from "@/lib/env";
import { unavailable } from "@/lib/errors";
import { httpBusProvider } from "./http";
import { mockBusProvider } from "./mock";
import type { BusProvider } from "./types";

let override: BusProvider | null = null;
/** Tests swap in providers that fail on purpose. */
export const setBusProvider = (p: BusProvider | null) => { override = p; };

export function busProvider(): BusProvider {
  if (override) return override;
  const e = env();
  if (e.BUS_PROVIDER_URL && e.BUS_PROVIDER_API_KEY) return httpBusProvider;
  if (e.DEMO_MODE) return mockBusProvider;
  throw unavailable("Bus inventory");
}
