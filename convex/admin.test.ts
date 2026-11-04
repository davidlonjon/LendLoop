import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { allItems, drillFields, first, freezeToday, neighborhood, pageOf } from "./test.fixtures";

freezeToday();

describe("RULE-003: admins have three extra powers over other people's data", () => {
  test("the scenario: Dana views all loans and marks Alice, but can't approve Bob's request", async () => {
    const { alice, bob, dana, drill, ids, insertLoan, loan } = await neighborhood();
    // Requested before the drill's earlier loan became overdue, which would block it.
    const request = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-03",
      status: "returned",
    });
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-05",
      endDate: "2026-11-08",
      status: "approved",
    });

    // All loans, current and returned, with first names only. Bob's pending
    // request isn't a loan, so it is in neither list.
    expect(
      await pageOf(dana.query(api.admin.listLoans, { ...allItems, status: "approved" })),
    ).toEqual([
      expect.objectContaining({
        status: "approved",
        overdue: true,
        lenderFirstName: "Alice",
        borrowerFirstName: "Carol",
      }),
    ]);
    expect(
      await pageOf(dana.query(api.admin.listLoans, { ...allItems, status: "returned" })),
    ).toEqual([expect.objectContaining({ status: "returned", overdue: false })]);

    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: true });
    expect(
      first(await pageOf(bob.query(api.tools.listAll, { ...allItems }))).ownerTrustedLender,
    ).toBe(true);
    expect(await pageOf(dana.query(api.admin.listLenders, { ...allItems }))).toEqual([
      {
        _id: ids.alice,
        firstName: "Alice",
        email: "alice@example.com",
        trustedLender: true,
        activeListings: 1,
      },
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
    const pending = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "pending",
    });
    await dana.mutation(api.tools.remove, { toolId: drill });
    expect(await pageOf(t.query(api.tools.listPublic, { ...allItems }))).toEqual([]);
    expect((await loan(pending)).status).toBe("cancelled");
    expect(await notifications()).toEqual([
      ["request_cancelled_listing_removed", "bob@example.com"],
    ]);
  });

  test("an admin can't edit someone's listing or mark their loan returned", async () => {
    const { dana, drill, insertLoan } = await neighborhood();
    const current = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-08",
      endDate: "2026-11-12",
      status: "approved",
    });
    await expect(
      dana.mutation(api.tools.update, { toolId: drill, ...drillFields, name: "Moderated" }),
    ).rejects.toThrow("You can only edit your own listings.");
    await expect(dana.mutation(api.loans.markReturned, { loanId: current })).rejects.toThrow(
      "Only the lender can mark this loan returned.",
    );
  });

  test("users get none of the three powers", async () => {
    const { carol, drill, ids } = await neighborhood();
    await expect(
      carol.query(api.admin.listLoans, { ...allItems, status: "approved" }),
    ).rejects.toThrow("Only admins can do this.");
    await expect(carol.query(api.admin.listLenders, { ...allItems })).rejects.toThrow(
      "Only admins can do this.",
    );
    await expect(
      carol.mutation(api.admin.setTrustedLender, { userId: ids.carol, trusted: true }),
    ).rejects.toThrow("Only admins can do this.");
    await expect(carol.mutation(api.tools.remove, { toolId: drill })).rejects.toThrow(
      "You can only remove your own listings.",
    );
  });
});

/** Moves the frozen clock on a minute, without running scheduled functions. */
function aMinuteLater() {
  vi.setSystemTime(Date.now() + 60_000);
}

describe("the Admin page's counts", () => {
  test("an admin sees how many loans are overdue, and a user can't", async () => {
    const { bob, dana, insertLoan } = await neighborhood();
    const counts = { overdueLoans: 0, failedAutomations: 0, retryingDeliveries: 0 };
    expect(await dana.query(api.admin.summary, {})).toEqual(counts);
    for (const [startDate, endDate, status] of [
      ["2026-11-01", "2026-11-03", "approved"], // overdue
      ["2026-11-04", "2026-11-09", "approved"], // overdue: ended yesterday
      ["2026-11-05", "2026-11-10", "approved"], // due back today, not overdue
      ["2026-11-01", "2026-11-02", "returned"],
    ] as const) {
      await insertLoan({ borrower: "carol", startDate, endDate, status });
    }
    expect(await dana.query(api.admin.summary, {})).toEqual({ ...counts, overdueLoans: 2 });
    await expect(bob.query(api.admin.summary, {})).rejects.toThrow("Only admins can do this.");
  });
});

describe("RULE-019: admin actions are recorded", () => {
  test("the scenario: Dana's removal and mark, and an operator's grant, newest first", async () => {
    const { t, dana, drill, ids } = await neighborhood();
    aMinuteLater();
    await dana.mutation(api.tools.remove, { toolId: drill });
    aMinuteLater();
    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: true });
    aMinuteLater();
    await t.mutation(internal.users.setRole, { email: "carol@example.com", role: "admin" });

    expect(await pageOf(dana.query(api.admin.listAuditLog, { ...allItems }))).toEqual([
      expect.objectContaining({
        action: "made_admin",
        byOperator: true,
        actorFirstName: null,
        targetFirstName: "Carol",
        toolName: null,
      }),
      expect.objectContaining({
        action: "trusted_lender_marked",
        byOperator: false,
        actorFirstName: "Dana",
        targetFirstName: "Alice",
        toolName: null,
      }),
      expect.objectContaining({
        action: "listing_removed",
        byOperator: false,
        actorFirstName: "Dana",
        targetFirstName: "Alice",
        toolName: "Drill",
      }),
      // The fixture's own grant, when the neighborhood was set up.
      expect.objectContaining({ action: "made_admin", byOperator: true, targetFirstName: "Dana" }),
    ]);
  });

  test("unmarking and removing the admin role are recorded too", async () => {
    const { t, dana, ids } = await neighborhood();
    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: true });
    aMinuteLater();
    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: false });
    aMinuteLater();
    await t.mutation(internal.users.setRole, { email: "carol@example.com", role: "admin" });
    aMinuteLater();
    await t.mutation(internal.users.setRole, { email: "carol@example.com", role: "user" });

    const actions = (await pageOf(dana.query(api.admin.listAuditLog, { ...allItems }))).map(
      (entry) => entry.action,
    );
    expect(actions.slice(0, 2)).toEqual(["made_user", "made_admin"]);
    expect(actions.slice(2, 4)).toEqual(["trusted_lender_unmarked", "trusted_lender_marked"]);
  });

  test("ordinary actions, and admin calls that change nothing, are not recorded", async () => {
    const { t, alice, dana, ids } = await neighborhood();
    const before = await pageOf(dana.query(api.admin.listAuditLog, { ...allItems }));

    // Owners removing their own listings, an admin included, use no admin power.
    const saw = await alice.mutation(api.tools.create, { ...drillFields, name: "Saw" });
    await alice.mutation(api.tools.remove, { toolId: saw });
    const rake = await dana.mutation(api.tools.create, { ...drillFields, name: "Rake" });
    await dana.mutation(api.tools.remove, { toolId: rake });
    // Alice is not a Trusted Lender, and Dana is already an admin.
    await dana.mutation(api.admin.setTrustedLender, { userId: ids.alice, trusted: false });
    await t.mutation(internal.users.setRole, { email: "dana@example.com", role: "admin" });

    expect(await pageOf(dana.query(api.admin.listAuditLog, { ...allItems }))).toEqual(before);
  });

  test("only admins can read the log, and it names people by first name only", async () => {
    const { carol, dana } = await neighborhood();
    await expect(carol.query(api.admin.listAuditLog, { ...allItems })).rejects.toThrow(
      "Only admins can do this.",
    );
    const entry = first(await pageOf(dana.query(api.admin.listAuditLog, { ...allItems })));
    expect(Object.keys(entry).sort()).toEqual(
      ["_id", "action", "actorFirstName", "at", "byOperator", "targetFirstName", "toolName"].sort(),
    );
  });
});
