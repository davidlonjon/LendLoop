// Dates are calendar days written YYYY-MM-DD, and "today" is the current date
// in UTC everywhere. Strings in this format compare correctly as text.

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects days that don't exist, like 2026-02-30, which Date rolls over.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

type DateRange = { startDate: string; endDate: string };

/** Two ranges with both ends included overlap when each starts by the other's end. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

/**
 * What is wrong with a request's dates on their own, if anything (RULE-009).
 * The request form shows it as the dates are typed, and Convex refuses with it.
 */
export function requestDatesProblem(dates: DateRange, today: string): string | null {
  if (!isCalendarDate(dates.startDate) || !isCalendarDate(dates.endDate)) {
    return "Dates must be real days, written YYYY-MM-DD.";
  }
  if (dates.startDate < today) {
    return "The start date can't be in the past.";
  }
  if (dates.endDate < dates.startDate) {
    return "The end date can't be before the start date.";
  }
  return null;
}

/** The first of the booked ranges that the dates overlap, if any. */
export function firstOverlap<T extends DateRange>(dates: DateRange, booked: T[]): T | null {
  return booked.find((range) => rangesOverlap(range, dates)) ?? null;
}

/** Days in a range, both ends included. */
export function daysIncluded({ startDate, endDate }: DateRange): number {
  const day = (value: string) => Date.parse(`${value}T00:00:00Z`);
  return Math.round((day(endDate) - day(startDate)) / 86_400_000) + 1;
}

type LoanDates = DateRange & { status: string };

/** RULE-005: lent out from the loan's start date until the lender marks it returned. */
export function isLentOut(loan: LoanDates, today: string): boolean {
  return loan.status === "approved" && loan.startDate <= today;
}

/** RULE-013: approved, not returned, and the end date is before today. */
export function isOverdue(loan: LoanDates, today: string): boolean {
  return loan.status === "approved" && loan.endDate < today;
}
