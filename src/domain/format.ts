import type { BusType, Trip } from "./types";
import { language, type LanguageCode } from "./languages";

/** Buses run on Indian time wherever the passenger's device is. */
export const TRIP_TZ = "Asia/Kolkata";

export const rupees = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);

const loc = (lang: LanguageCode) => {
  const l = language(lang).locale;
  // Latin digits everywhere: they match what is printed on buses and tickets.
  return Intl.DateTimeFormat.supportedLocalesOf(l).length ? `${l}-u-nu-latn` : "en-IN";
};

export const formatTime = (iso: string | Date, lang: LanguageCode = "en") =>
  new Intl.DateTimeFormat(loc(lang), { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TRIP_TZ }).format(new Date(iso)).replace(/\u202f/g, " ").replace(/\b(am|pm)\b/, (m) => m.toUpperCase());

/** Formats a calendar date (YYYY-MM-DD) without shifting it across timezones. */
export const formatDate = (ymd: string, lang: LanguageCode = "en") =>
  new Intl.DateTimeFormat(loc(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

export const shortDate = (ymd: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));

export const duration = (min: number) => `${Math.floor(min / 60)} hr${min % 60 ? ` ${min % 60} min` : ""}`;

export const BUS_TYPE_LABEL: Record<BusType, string> = {
  AC_SLEEPER: "AC sleeper", NON_AC_SLEEPER: "Non-AC sleeper", AC_SEMI_SLEEPER: "AC semi-sleeper",
  NON_AC_SEMI_SLEEPER: "Non-AC semi-sleeper", AC_SEATER: "AC seater", NON_AC_SEATER: "Non-AC seater",
};
export const AMENITY_LABEL: Record<string, string> = {
  toilet: "Toilet", charging: "Charging point", tracking: "Live tracking", wifi: "Wi-Fi", water: "Water bottle", blanket: "Blanket",
};
export const FACILITY_LABEL: Record<string, string> = {
  wheelchair_access: "Wheelchair access", boarding_assistance: "Boarding assistance", priority_seating: "Priority seating", audio_announcements: "Audio announcements",
};
export const ASSISTANCE_LABEL: Record<string, string> = {
  wheelchair: "Wheelchair assistance", boarding: "Help while boarding", lower_berth: "Lower berth preference",
  visual: "Assistance for visual impairment", hearing: "Hearing-related assistance", other: "Other assistance",
};

export function cancellationText(tiers: Trip["cancellation"]): string[] {
  return tiers.map((t, i) => {
    const pct = t.refundPercent ? `${t.refundPercent}% refund` : "No refund";
    if (i === 0) return `${pct} if cancelled more than ${t.hoursBefore} hours before departure`;
    return t.hoursBefore ? `${pct} between ${t.hoursBefore} and ${tiers[i - 1].hoursBefore} hours before` : `${pct} within ${tiers[i - 1].hoursBefore} hours of departure`;
  });
}

export const minutesOfDay = (iso: string) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TRIP_TZ }).format(new Date(iso)).split(":").map(Number);
  return h * 60 + m;
};
