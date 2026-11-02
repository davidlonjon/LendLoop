import { ConvexError } from "convex/values";
import type { BadgeTone } from "./common";

const sameYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const otherYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** "Nov 15", or "Jan 3, 2027" outside the current year. Dates are UTC days. */
export function formatDate(day: string) {
  const date = new Date(`${day}T00:00:00Z`);
  const format = date.getUTCFullYear() === new Date().getUTCFullYear() ? sameYear : otherYear;
  return format.format(date);
}

export function formatRange(range: { startDate: string; endDate: string }) {
  return range.startDate === range.endDate
    ? formatDate(range.startDate)
    : `${formatDate(range.startDate)} – ${formatDate(range.endDate)}`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "2 days ago", "yesterday", "in 5 minutes", "just now" or "in under a minute". */
export function timeAgo(at: number, now = Date.now()) {
  const elapsed = now - at;
  for (const [unit, ms] of UNITS) {
    if (Math.abs(elapsed) >= ms) {
      return relative.format(-Math.round(elapsed / ms), unit);
    }
  }
  return elapsed >= 0 ? "just now" : "in under a minute";
}

/** The message Convex refused with, or a generic one for anything unexpected. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (error instanceof ConvexError && typeof error.data === "string") {
    return error.data;
  }
  return fallback;
}

export const statusLabels = {
  pending: { label: "Pending", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  declined: { label: "Declined", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  returned: { label: "Returned", tone: "blue" },
} as const satisfies Record<string, { label: string; tone: BadgeTone }>;

/** A calendar day, YYYY-MM-DD, as a local Date at midnight, for the calendar. */
export function dayToDate(day: string) {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, date);
}

/** A local Date from the calendar, as a calendar day, YYYY-MM-DD. */
export function dateToDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
