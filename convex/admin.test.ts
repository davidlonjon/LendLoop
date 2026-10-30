import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { drillFields, freezeToday, neighborhood } from "./test.fixtures";

freezeToday();

describe("RULE-003: admins have exactly three extra powers", () => {
  test("the scenario: Dana views all loans and marks Alice, but can't approve Bob's request", async () => {
    const { alice, bob, dana, drill, ids, insertLoan, loan } = await neighborhood();
    await insertLoan({ borrower: "carol", startDate: "2026-11-01", endDate: "2026-11-03", status: "returned" });
    await insertLoan({ borrower: "carol", startDate: "2026-11-05", endDate: "2026-11-08", status: "approved" });
    const request = await bob.mutation(api.loans.request, { toolId: drill, startDate: "2026-11-15", endDate: "2026-11-17" });

    // All loans: approved and returned requests, newest first, with first names only.
    expect(await dana.query(api.admin.listLoans, {})).toEqual([
      expect.objectContaining({ status: "approved", overdue: true, lenderFirstName: "Alice", borrowerFirstName: "Carol" }),
      expect.objectContaining({ status: "returned", overdue: false }),
    ]);

    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: true });
    expect((await bob.query(api.tools.listAll, {}))[0].ownerTrustedLender).toBe(true);
    expect(await dana.query(api.admin.listLenders, {})).toEqual([
      { _id: ids.alice, firstName: "Alice", email: "alice@example.com", trustedLender: true, activeListings: 1 },
    ]);

    await expect(dana.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "Only the lender can approve this request.",
    );
    expect((await loan(request)).status).toBe("pending");

    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: false });
    expect((await alice.query(api.users.current, {}))?.trustedLender).toBe(false);
  });

  test("an admin removes any listing, with the usual effects", async () => {
    const { t, dana, drill, insertLoan, loan, notifications } = await neighborhood();
    const pending = await insertLoan({ borrower: "bob", startDate: "2026-11-15", endDate: "2026-11-17", status: "pending" });
    await dana.mutation(api.tools.remove, { toolId: drill });
    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
    expect((await loan(pending)).status).toBe("cancelled");
    expect(await notifications()).toEqual([["request_cancelled_listing_removed", "bob@example.com"]]);
  });

  test("an admin can't edit someone's listing or mark their loan returned", async () => {
    const { dana, drill, insertLoan } = await neighborhood();
    const current = await insertLoan({ borrower: "bob", startDate: "2026-11-08", endDate: "2026-11-12", status: "approved" });
    await expect(
      dana.mutation(api.tools.update, { toolId: drill, ...drillFields, name: "Moderated" }),
    ).rejects.toThrow("You can only edit your own listings.");
    await expect(dana.mutation(api.loans.markReturned, { loanId: current })).rejects.toThrow(
      "Only the lender can mark this loan returned.",
    );
  });

  test("users get none of the three powers", async () => {
    const { carol, drill, ids } = await neighborhood();
    await expect(carol.query(api.admin.listLoans, {})).rejects.toThrow("Only admins can do this.");
    await expect(carol.query(api.admin.listLenders, {})).rejects.toThrow("Only admins can do this.");
    await expect(
      carol.mutation(api.admin.setTrustedLender, { userId: ids.carol, trusted: true }),
    ).rejects.toThrow("Only admins can do this.");
    await expect(carol.mutation(api.tools.remove, { toolId: drill })).rejects.toThrow(
      "You can only remove your own listings.",
    );
  });
});
