import type { BookingStatus } from "@/generated/prisma/enums";

/** The only moves a booking can make. Anything else is a bug or an attack. */
export const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  SEARCHING: ["BUS_SELECTED", "EXPIRED", "CANCELLED"],
  BUS_SELECTED: ["SEAT_LOCKED", "EXPIRED", "CANCELLED"],
  SEAT_LOCKED: ["BUS_SELECTED", "PASSENGER_DETAILS_COMPLETED", "EXPIRED", "CANCELLED"],
  PASSENGER_DETAILS_COMPLETED: ["BUS_SELECTED", "PAYMENT_PENDING", "EXPIRED", "CANCELLED"],
  // Back to details when the passenger edits, sideways to EXPIRED when the hold runs out.
  PAYMENT_PENDING: ["PASSENGER_DETAILS_COMPLETED", "PAYMENT_VERIFIED", "FAILED", "EXPIRED", "CANCELLED"],
  PAYMENT_VERIFIED: ["PROVIDER_CONFIRMATION_PENDING"],
  PROVIDER_CONFIRMATION_PENDING: ["CONFIRMED", "RECONCILIATION_REQUIRED"],
  RECONCILIATION_REQUIRED: ["CONFIRMED", "REFUND_PENDING"],
  CONFIRMED: ["CANCELLED", "REFUND_PENDING"],
  // Money that arrives after a booking lapsed is always returned, or honoured if the seat is still free.
  FAILED: ["PAYMENT_VERIFIED", "REFUND_PENDING"],
  EXPIRED: ["PAYMENT_VERIFIED", "REFUND_PENDING"],
  CANCELLED: ["REFUND_PENDING"],
  REFUND_PENDING: ["REFUNDED"],
  REFUNDED: [],
};

export const canTransition = (from: BookingStatus, to: BookingStatus) => TRANSITIONS[from].includes(to);

/** States in which seats and details can still be edited. */
export const EDITABLE: BookingStatus[] = ["SEARCHING", "BUS_SELECTED", "SEAT_LOCKED", "PASSENGER_DETAILS_COMPLETED", "PAYMENT_PENDING"];
