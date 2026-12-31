import { Ban, CircleCheck, Clock, RotateCcw, TriangleAlert } from "lucide-react";
import type { BookingStatus } from "@/generated/prisma/enums";

const S: Record<BookingStatus, [string, string, typeof Clock]> = {
  SEARCHING: ["Not started", "text-soft", Clock], BUS_SELECTED: ["Bus chosen", "text-soft", Clock], SEAT_LOCKED: ["Seats held", "text-blue-ink", Clock], PASSENGER_DETAILS_COMPLETED: ["Ready to pay", "text-blue-ink", Clock], PAYMENT_PENDING: ["Waiting for payment", "text-blue-ink", Clock],
  PAYMENT_VERIFIED: ["Paid, confirming seats", "text-warn-ink", Clock], PROVIDER_CONFIRMATION_PENDING: ["Paid, confirming seats", "text-warn-ink", Clock], RECONCILIATION_REQUIRED: ["Paid, checking with the operator", "text-warn-ink", TriangleAlert],
  CONFIRMED: ["Confirmed", "text-ok-ink", CircleCheck], FAILED: ["Not completed", "text-bad-ink", Ban], EXPIRED: ["Expired", "text-soft", Ban], CANCELLED: ["Cancelled", "text-bad-ink", Ban], REFUND_PENDING: ["Refund on its way", "text-warn-ink", RotateCcw], REFUNDED: ["Refunded", "text-ok-ink", RotateCcw],
};
export const statusLabel = (s: BookingStatus) => S[s][0];
export function Status({ s }: { s: BookingStatus }) { const [label, color, Icon] = S[s]; return <span className={`inline-flex items-center gap-1.5 font-semibold ${color}`}><Icon className="size-5 shrink-0" aria-hidden />{label}</span>; }
