import type { BookingContext, Step } from "@/conversation/context";

const SCREEN: Partial<Record<Step, string>> = {
  RESULTS: "/book/results", BOARDING: "/book/points", DROPPING: "/book/points", CONFIRM_POINTS: "/book/points", SEATS: "/book/seats",
  PASSENGER: "/book/passengers", CONFIRM_PASSENGER: "/book/passengers", ASSISTANCE: "/book/passengers", SUMMARY: "/book/summary", PAYMENT: "/book/payment",
};
/** The screen that belongs to a step. Null means the questions that the assistant or the search form can both ask. */
export function screenFor(step: Step, c: BookingContext): string | null {
  return step === "DONE" ? `/book/confirmation/${c.bookingId}` : (SCREEN[step] ?? null);
}
