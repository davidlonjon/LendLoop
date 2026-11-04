import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { allItems, freezeToday, neighborhood, pageOf } from "./test.fixtures";

freezeToday();

describe("seed", () => {
  test("adds an overdue loan, sends no notifications, and runs only once", async () => {
    const { t, bob } = await neighborhood();
    await t.mutation(internal.seed.run, {});

    const overdue = await t.query(internal.automation.overdueLoans, {});
    expect(overdue).toEqual([
      expect.objectContaining({
        borrowerEmail: "ben@example.com",
        toolName: "Ladder",
        endDate: "2026-11-07",
      }),
    ]);
    expect(await t.run((ctx) => ctx.db.query("outbox").collect())).toEqual([]);
    expect((await pageOf(bob.query(api.tools.listAll, { ...allItems }))).length).toBe(9);
    await expect(t.mutation(internal.seed.run, {})).rejects.toThrow("already there");
  });

  test("with your email, you get an overdue loan, a pending request and an incoming one", async () => {
    const { t, bob } = await neighborhood();
    await t.mutation(internal.seed.run, { you: "Bob@example.com" });

    const mine = await pageOf(bob.query(api.loans.listMine, { ...allItems }));
    expect(mine.map((l) => [l.toolName, l.status, l.overdue])).toEqual(
      expect.arrayContaining([
        ["Wheelbarrow", "approved", true],
        ["Circular saw", "pending", false],
      ]),
    );
    const incoming = await pageOf(bob.query(api.loans.listIncoming, { ...allItems }));
    expect(incoming).toEqual([
      expect.objectContaining({ toolName: "Garden hose", borrowerFirstName: "Dev" }),
    ]);
  });

  test("refuses an email that never signed in", async () => {
    const { t } = await neighborhood();
    await expect(t.mutation(internal.seed.run, { you: "nobody@example.com" })).rejects.toThrow(
      "Sign in to LendLoop once first.",
    );
  });
});
