import { describe, expect, test } from "vitest";
import { addDays, daysIncluded, firstOverlap, requestDatesProblem } from "./lib/dates";

// The checks the request form runs as dates are typed, and Convex runs again
// on every request (RULE-009).
describe("RULE-009: request dates, checked in the form and in Convex", () => {
  const today = "2026-11-10";

  test("today, a later start, and a one-day loan are fine", () => {
    expect(requestDatesProblem({ startDate: today, endDate: today }, today)).toBeNull();
    expect(
      requestDatesProblem({ startDate: "2026-11-12", endDate: "2026-11-15" }, today),
    ).toBeNull();
  });

  test("each problem has its message", () => {
    expect(requestDatesProblem({ startDate: "2026-11-09", endDate: "2026-11-12" }, today)).toBe(
      "The start date can't be in the past.",
    );
    expect(requestDatesProblem({ startDate: "2026-11-12", endDate: "2026-11-11" }, today)).toBe(
      "The end date can't be before the start date.",
    );
    expect(requestDatesProblem({ startDate: "2026-02-30", endDate: "2026-03-01" }, today)).toBe(
      "Dates must be real days, written YYYY-MM-DD.",
    );
    expect(requestDatesProblem({ startDate: "", endDate: "2026-11-12" }, today)).toBe(
      "Dates must be real days, written YYYY-MM-DD.",
    );
  });

  test("the booking window: a start at most 90 days from today, a loan of at most 30 days", () => {
    // 90 days after 2026-11-10 is 2027-02-08; 2026-11-15 to 2026-12-14 is 30 days.
    expect(
      requestDatesProblem({ startDate: "2027-02-08", endDate: "2027-02-08" }, today),
    ).toBeNull();
    expect(requestDatesProblem({ startDate: "2027-02-09", endDate: "2027-02-09" }, today)).toBe(
      "The start date can be at most 90 days from today.",
    );
    expect(
      requestDatesProblem({ startDate: "2026-11-15", endDate: "2026-12-14" }, today),
    ).toBeNull();
    expect(requestDatesProblem({ startDate: "2026-11-15", endDate: "2026-12-15" }, today)).toBe(
      "A loan can last at most 30 days.",
    );
  });

  test("adding days crosses months, years and leap days", () => {
    expect(addDays(today, 90)).toBe("2027-02-08");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays(today, 0)).toBe(today);
  });

  test("the first booked range the dates overlap, both ends included", () => {
    const booked = [
      { startDate: "2026-11-12", endDate: "2026-11-13" },
      { startDate: "2026-11-20", endDate: "2026-11-22" },
    ];
    expect(firstOverlap({ startDate: "2026-11-10", endDate: "2026-11-11" }, booked)).toBeNull();
    expect(firstOverlap({ startDate: "2026-11-13", endDate: "2026-11-21" }, booked)).toEqual(
      booked[0],
    );
    expect(firstOverlap({ startDate: "2026-11-22", endDate: "2026-11-25" }, booked)).toEqual(
      booked[1],
    );
  });

  test("the number of days counts both ends", () => {
    expect(daysIncluded({ startDate: today, endDate: today })).toBe(1);
    expect(daysIncluded({ startDate: "2026-11-30", endDate: "2026-12-02" })).toBe(3);
    expect(daysIncluded({ startDate: "2028-02-28", endDate: "2028-03-01" })).toBe(3);
  });
});
