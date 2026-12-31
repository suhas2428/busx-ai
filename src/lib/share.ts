import { cityName } from "@/domain/cities";
import { formatTime, shortDate } from "@/domain/format";
import type { BookingView } from "@/server/booking/view";
/** No phone number or age: shared text can travel further than expected. */
export const shareText = (b: BookingView) =>
  `${b.isDemo ? "DEMO TICKET, not valid for travel. " : ""}${cityName(b.sourceId)} to ${cityName(b.destinationId)}, ${shortDate(b.travelDate)}. ${b.trip.operator.name}. Board at ${b.boardingPoint!.name}, ${formatTime(b.boardingPoint!.time)}. Seats ${b.seats.join(", ")}. PNR ${b.pnr ?? b.reference}.`;
