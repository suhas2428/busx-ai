import "server-only";
import { busProvider } from "./bus";
import { paymentGateway } from "./payments";
/** True when any part of a booking is simulated. */
export function demoMode(): boolean {
  try { return busProvider().isDemo || paymentGateway().isDemo; } catch { return false; }
}
