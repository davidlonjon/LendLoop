import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { isOverdue } from "./lib/dates";
import { allItems, first, freezeToday, neighborhood, pageOf, setToday } from "./test.fixtures";

freezeToday();

describe("RULE-001: identity comes from the session", () => {
  test("Bob can't approve as Alice by claiming to be her in the arguments", async () => {
    const { bob, ids, insertLoan, loan } = await neighborhood();
    const request = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-16",
      status: "pending",
    });

    await expect(
      bob.mutation(api.loans.approve, { loanId: request, userId: ids.alice } as never),
    ).rejects.toThrow();
    await expect(bob.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "Only the lender can approve this request.",
    );
    expect((await loan(request)).status).toBe("pending");
  });
});

describe("request lists", () => {
  test("My requests and Incoming requests read each group on its own", async () => {
    const { alice, bob, insertLoan } = await neighborhood();
    for (const [status, day] of [
      ["approved", "05"], // overdue: ended before TODAY
      ["pending", 20],
      ["approved", 21],
      ["declined", 22],
      ["cancelled", 23],
      ["returned", 24],
    ] as const) {
      await insertLoan({
        borrower: "bob",
        startDate: `2026-11-${day}`,
        endDate: `2026-11-${day}`,
        status,
      });
    }
    type Group = "overdue" | "pending" | "approved" | "past";
    const describe = async (result: Promise<{ page: { status: string; overdue: boolean }[] }>) =>
      (await result).page.map(
        (request) => `${request.status}${request.overdue ? ", overdue" : ""}`,
      );
    const mine = (group: Group) => describe(bob.query(api.loans.listMine, { ...allItems, group }));
    const incoming = (group: Group) =>
      describe(alice.query(api.loans.listIncoming, { ...allItems, group }));

    for (const list of [mine, incoming]) {
      // Overdue loans have a group of their own, which the pages show first.
      expect(await list("overdue")).toEqual(["approved, overdue"]);
      expect(await list("pending")).toEqual(["pending"]);
      expect(await list("approved")).toEqual(["approved"]);
      // Past: newest first within each status, by status from the end of the alphabet.
      expect(await list("past")).toEqual(["returned", "declined", "cancelled"]);
    }
  });
});

describe("navigation counts", () => {
  test("the lender's requests waiting for an answer, and the borrower's overdue loans, as numbers only", async () => {
    const { alice, bob, carol, insertLoan } = await neighborhood();
    for (const [borrower, day, status] of [
      ["bob", 20, "pending"],
      ["carol", 21, "pending"],
      ["carol", 22, "approved"],
      ["bob", 23, "declined"],
    ] as const) {
      await insertLoan({
        borrower,
        startDate: `2026-11-${day}`,
        endDate: `2026-11-${day}`,
        status,
      });
    }
    expect(await alice.query(api.loans.counts, {})).toEqual({ incomingPending: 2, myOverdue: 0 });
    expect(await bob.query(api.loans.counts, {})).toEqual({ incomingPending: 0, myOverdue: 0 });

    // Overdue: approved, and ended before TODAY (RULE-013).
    await insertLoan({
      borrower: "bob",
      startDate: "2026-11-01",
      endDate: "2026-11-09",
      status: "approved",
    });
    await insertLoan({
      borrower: "bob",
      startDate: "2026-11-01",
      endDate: "2026-11-02",
      status: "returned",
    });
    expect(await bob.query(api.loans.counts, {})).toEqual({ incomingPending: 0, myOverdue: 1 });
    expect(await carol.query(api.loans.counts, {})).toEqual({ incomingPending: 0, myOverdue: 0 });
  });
});

describe("RULE-008: request statuses", () => {
  test("a declined request can't be approved", async () => {
    const { alice, insertLoan, loan } = await neighborhood();
    const request = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-16",
      status: "declined",
    });
    await expect(alice.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "This request is declined, so it can't become approved.",
    );
    expect((await loan(request)).status).toBe("declined");
  });

  test("final statuses stay final, and only an approved loan can be returned", async () => {
    const { alice, bob, insertLoan } = await neighborhood();
    const cancelled = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-16",
      status: "cancelled",
    });
    const returned = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-01",
      endDate: "2026-11-02",
      status: "returned",
    });
    const pending = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "pending",
    });

    await expect(alice.mutation(api.loans.decline, { loanId: cancelled })).rejects.toThrow(
      "This request is cancelled, so it can't become declined.",
    );
    await expect(bob.mutation(api.loans.cancel, { loanId: returned })).rejects.toThrow(
      "This request is returned, so it can't become cancelled.",
    );
    await expect(alice.mutation(api.loans.markReturned, { loanId: pending })).rejects.toThrow(
      "This request is pending, so it can't become returned.",
    );
  });
});

describe("RULE-009: a request must be possible", () => {
  test("the scenario: an overlap, the owner, a past start, a start over 90 days ahead and a loan over 30 days are refused", async () => {
    const { alice, bob, drill, insertLoan } = await neighborhood();
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-12",
      endDate: "2026-11-14",
      status: "approved",
    });

    await expect(
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-14",
        endDate: "2026-11-16",
      }),
    ).rejects.toThrow("Those dates overlap an approved loan of this tool.");
    await expect(
      alice.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-15",
        endDate: "2026-11-16",
      }),
    ).rejects.toThrow("You can't borrow your own tool.");
    await expect(
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-09",
        endDate: "2026-11-11",
      }),
    ).rejects.toThrow("The start date can't be in the past.");
    // The booking window: 90 days after 2026-11-10 is 2027-02-08.
    await expect(
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2027-02-09",
        endDate: "2027-02-09",
      }),
    ).rejects.toThrow("The start date can be at most 90 days from today.");
    await expect(
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-15",
        endDate: "2026-12-15",
      }),
    ).rejects.toThrow("A loan can last at most 30 days.");

    await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-16",
    });
    expect(await pageOf(bob.query(api.loans.listMine, { ...allItems }))).toEqual([
      expect.objectContaining({
        toolName: "Drill",
        lenderFirstName: "Alice",
        startDate: "2026-11-15",
        endDate: "2026-11-16",
        status: "pending",
      }),
    ]);
  });

  test("dates must be real days in order; today and one-day loans are fine", async () => {
    const { bob, drill } = await neighborhood();
    const ask = (startDate: string, endDate: string) =>
      bob.mutation(api.loans.request, { toolId: drill, startDate, endDate });

    await expect(ask("2026-11-16", "2026-11-15")).rejects.toThrow(
      "The end date can't be before the start date.",
    );
    await expect(ask("2026-02-30", "2026-03-01")).rejects.toThrow("Dates must be real days");
    await expect(ask("11/15/2026", "11/16/2026")).rejects.toThrow("Dates must be real days");
    await ask("2026-11-10", "2026-11-10");
  });

  test("a tool with an overdue loan can't be requested until it is marked returned", async () => {
    const { alice, bob, drill, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-09",
      status: "approved",
    });
    const ask = () =>
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-20",
        endDate: "2026-11-21",
      });

    // An overdue loan has no end: even dates long after it are refused.
    await expect(ask()).rejects.toThrow("This tool hasn't been returned from its last loan yet.");
    await alice.mutation(api.loans.markReturned, { loanId: late });
    await ask();
  });

  test("only approved loans block a request, not pending ones", async () => {
    const { bob, drill, insertLoan } = await neighborhood();
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-12",
      endDate: "2026-11-14",
      status: "pending",
    });
    await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-13",
      endDate: "2026-11-15",
    });
  });
});

describe("RULE-010: approving declines the overlapping requests", () => {
  test("the scenario: Carol's overlapping request is declined and she is notified", async () => {
    const { alice, bob, carol, drill, loan, notifications } = await neighborhood();
    const bobs = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    const carols = await carol.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-16",
      endDate: "2026-11-18",
    });
    const later = await carol.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-20",
      endDate: "2026-11-21",
    });

    await alice.mutation(api.loans.approve, { loanId: bobs });

    expect((await loan(bobs)).status).toBe("approved");
    expect((await loan(carols)).status).toBe("declined");
    expect((await loan(later)).status).toBe("pending");
    expect((await notifications()).slice(3)).toEqual([
      ["request_approved", "bob@example.com"],
      ["request_declined_overlap", "carol@example.com"],
    ]);
  });

  test("only the lender approves or declines; the borrower and an admin can't", async () => {
    const { alice, bob, dana, drill, loan, notifications } = await neighborhood();
    const request = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    await expect(bob.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "Only the lender can approve this request.",
    );
    await expect(dana.mutation(api.loans.decline, { loanId: request })).rejects.toThrow(
      "Only the lender can decline this request.",
    );

    await alice.mutation(api.loans.decline, { loanId: request });
    expect((await loan(request)).status).toBe("declined");
    expect((await notifications()).at(-1)).toEqual(["request_declined", "bob@example.com"]);
  });

  test("approval is refused once the start date has passed", async () => {
    const { alice, bob, drill, loan } = await neighborhood();
    const request = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    setToday("2026-11-16");
    await expect(alice.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "This request's start date has passed.",
    );
    expect((await loan(request)).status).toBe("pending");
  });

  test("a request can't be approved while the tool is overdue, and can be once it is returned", async () => {
    const { alice, insertLoan, loan, notifications } = await neighborhood();
    const request = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-16",
      status: "pending",
    });
    const late = await insertLoan({
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-09",
      status: "approved",
    });

    await expect(alice.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "This tool hasn't been returned from its last loan yet.",
    );
    // Incoming requests says why, so the page offers no Approve.
    const incoming = await pageOf(alice.query(api.loans.listIncoming, { ...allItems }));
    expect(incoming.find((r) => r._id === request)?.toolOverdue).toBe(true);
    expect(incoming.find((r) => r._id === late)?.toolOverdue).toBe(false);
    // The request stays pending, and nobody is told anything yet.
    expect((await loan(request)).status).toBe("pending");
    expect(await notifications()).toEqual([]);

    await alice.mutation(api.loans.markReturned, { loanId: late });
    await alice.mutation(api.loans.approve, { loanId: request });
    expect((await loan(request)).status).toBe("approved");
  });

  test("approval checks for overlap with approved loans again", async () => {
    const { alice, drill, insertLoan, loan } = await neighborhood();
    const request = await insertLoan({
      toolId: drill,
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "pending",
    });
    await insertLoan({
      toolId: drill,
      borrower: "carol",
      startDate: "2026-11-17",
      endDate: "2026-11-18",
      status: "approved",
    });
    await expect(alice.mutation(api.loans.approve, { loanId: request })).rejects.toThrow(
      "These dates now overlap an approved loan of this tool.",
    );
    expect((await loan(request)).status).toBe("pending");
  });
});

describe("RULE-011: borrowers can cancel before the loan starts", () => {
  test("the scenario: Bob cancels before the start date, but not on it", async () => {
    const { bob, insertLoan, loan, notifications } = await neighborhood();
    const approved = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    const another = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "approved",
    });

    await bob.mutation(api.loans.cancel, { loanId: approved });
    expect((await loan(approved)).status).toBe("cancelled");
    expect(await notifications()).toEqual([["request_cancelled_by_borrower", "alice@example.com"]]);

    setToday("2026-11-20");
    await expect(bob.mutation(api.loans.cancel, { loanId: another })).rejects.toThrow(
      "This loan has started, so it can't be cancelled.",
    );
  });

  test("a pending request can be cancelled, by its borrower only", async () => {
    const { alice, bob, carol, insertLoan, loan } = await neighborhood();
    const request = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "pending",
    });
    for (const other of [alice, carol]) {
      await expect(other.mutation(api.loans.cancel, { loanId: request })).rejects.toThrow(
        "Only the borrower can cancel this request.",
      );
    }
    await bob.mutation(api.loans.cancel, { loanId: request });
    expect((await loan(request)).status).toBe("cancelled");
  });
});

describe("RULE-012: only the lender marks a loan returned", () => {
  test("the scenario: Bob can't, Alice can, and Bob is notified", async () => {
    const { alice, bob, insertLoan, loan, notifications } = await neighborhood();
    const current = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-08",
      endDate: "2026-11-12",
      status: "approved",
    });

    await expect(bob.mutation(api.loans.markReturned, { loanId: current })).rejects.toThrow(
      "Only the lender can mark this loan returned.",
    );
    await alice.mutation(api.loans.markReturned, { loanId: current });
    expect((await loan(current)).status).toBe("returned");
    expect(await notifications()).toEqual([["loan_returned", "bob@example.com"]]);
  });

  test("a loan that hasn't started can't be marked returned", async () => {
    const { alice, insertLoan } = await neighborhood();
    const future = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    await expect(alice.mutation(api.loans.markReturned, { loanId: future })).rejects.toThrow(
      "This loan hasn't started yet.",
    );
  });

  test("an overdue loan can be marked returned, and is then no longer overdue", async () => {
    const { alice, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-01",
      endDate: "2026-11-05",
      status: "approved",
    });
    expect(first(await pageOf(alice.query(api.loans.listIncoming, { ...allItems }))).overdue).toBe(
      true,
    );
    await alice.mutation(api.loans.markReturned, { loanId: late });
    expect((await pageOf(alice.query(api.loans.listIncoming, { ...allItems })))[0]).toMatchObject({
      status: "returned",
      overdue: false,
    });
  });
});

describe("RULE-013: when a loan is overdue", () => {
  test("the scenario: a loan that ended yesterday is overdue; one ending today is not until tomorrow", async () => {
    const { bob, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    const endsToday = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-10",
      endDate: "2026-11-10",
      status: "approved",
    });

    const overdue = async () =>
      Object.fromEntries(
        (await pageOf(bob.query(api.loans.listMine, { ...allItems }))).map((l) => [
          l._id,
          l.overdue,
        ]),
      );
    expect(await overdue()).toEqual({ [late]: true, [endsToday]: false });
    setToday("2026-11-11");
    expect(await overdue()).toEqual({ [late]: true, [endsToday]: true });
  });

  test("only approved loans are overdue", () => {
    const ended = { startDate: "2026-11-01", endDate: "2026-11-09" };
    expect(isOverdue({ ...ended, status: "approved" }, "2026-11-10")).toBe(true);
    for (const status of ["pending", "declined", "cancelled", "returned"]) {
      expect(isOverdue({ ...ended, status }, "2026-11-10")).toBe(false);
    }
  });
});

describe("RULE-014: the other party is notified", () => {
  test("the scenario: one notification each time, to whoever didn't cause it", async () => {
    const { alice, bob, drill, notifications } = await neighborhood();
    const request = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    expect(await notifications()).toEqual([["request_created", "alice@example.com"]]);

    await alice.mutation(api.loans.approve, { loanId: request });
    expect(await notifications()).toEqual([
      ["request_created", "alice@example.com"],
      ["request_approved", "bob@example.com"],
    ]);
  });

  test("a refused change records no notification", async () => {
    const { bob, insertLoan, notifications } = await neighborhood();
    const request = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "pending",
    });
    await expect(bob.mutation(api.loans.approve, { loanId: request })).rejects.toThrow();
    expect(await notifications()).toEqual([]);
  });
});

describe("RULE-015: messages carry only what the receiver needs", () => {
  test("the scenario: Bob's approval notice holds his details, the tool, the dates and the status, and nothing about Alice", async () => {
    const { t, alice, bob, drill } = await neighborhood();
    const request = await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    await alice.mutation(api.loans.approve, { loanId: request });

    const rows = await t.run((ctx) => ctx.db.query("outbox").collect());
    const approval = rows.find((row) => row.type === "request_approved")!;
    expect(approval.payload).toEqual({
      recipientEmail: "bob@example.com",
      recipientFirstName: "Bob",
      toolName: "Drill",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    expect(JSON.stringify(approval.payload)).not.toMatch(/alice/i);
  });

  test("request lists show the other party's first name, never an email", async () => {
    const { alice, bob, drill } = await neighborhood();
    await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-15",
      endDate: "2026-11-17",
    });
    const incoming = first(await pageOf(alice.query(api.loans.listIncoming, { ...allItems })));
    const mine = first(await pageOf(bob.query(api.loans.listMine, { ...allItems })));
    expect(incoming.borrowerFirstName).toBe("Bob");
    expect(mine.lenderFirstName).toBe("Alice");
    // The tool's ID and category, for its picture and a link to its page.
    expect(mine).toMatchObject({ toolId: drill, toolCategory: "Power tools" });
    expect(JSON.stringify([incoming, mine])).not.toContain("@");
  });
});
