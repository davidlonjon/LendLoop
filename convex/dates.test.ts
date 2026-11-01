import { describe, expect, test } from "vitest";
import { daysIncluded, firstOverlap, requestDatesProblem } from "./lib/dates";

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
