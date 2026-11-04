import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { MAX_PAGE_SIZE } from "./lib/model";
import {
  allItems,
  drillFields,
  first,
  freezeToday,
  neighborhood,
  pageOf,
  setToday,
} from "./test.fixtures";

freezeToday();

describe("RULE-004: users act only on their own listings", () => {
  test("Carol cannot edit or remove Alice's drill, even calling Convex directly", async () => {
    const { t, carol, drill } = await neighborhood();
    await expect(
      carol.mutation(api.tools.update, { toolId: drill, ...drillFields, description: "Mine now" }),
    ).rejects.toThrow("You can only edit your own listings.");
    await expect(carol.mutation(api.tools.remove, { toolId: drill })).rejects.toThrow(
      "You can only remove your own listings.",
    );
    const tool = await t.run(async (ctx) => (await ctx.db.get("tools", drill))!);
    expect(tool.description).toBe(drillFields.description);
    expect(tool.removedAt).toBeUndefined();
  });

  test("Alice edits and removes her own listing", async () => {
    const { alice, drill } = await neighborhood();
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, condition: "Worn" });
    expect((await pageOf(alice.query(api.tools.listMine, { ...allItems })))[0]).toMatchObject({
      condition: "Worn",
    });

    await alice.mutation(api.tools.remove, { toolId: drill });
    expect(await pageOf(alice.query(api.tools.listMine, { ...allItems }))).toEqual([]);
  });

  test("a new listing belongs to the caller, and no owner can be passed in", async () => {
    const { t, bob, ids } = await neighborhood();
    const saw = await bob.mutation(api.tools.create, { ...drillFields, name: "Saw" });
    expect((await t.run((ctx) => ctx.db.get("tools", saw)))?.ownerId).toBe(ids.bob);

    await expect(
      bob.mutation(api.tools.create, { ...drillFields, ownerId: ids.alice } as never),
    ).rejects.toThrow();
  });
});

describe("RULE-005: the public tool list shows only name and category", () => {
  test("free tools only, with their name, category and photo only", async () => {
    const { t, alice, insertLoan } = await neighborhood();
    const ladder = await alice.mutation(api.tools.create, {
      ...drillFields,
      name: "Ladder",
      category: "Hand tools",
    });
    const saw = await alice.mutation(api.tools.create, { ...drillFields, name: "Saw" });
    await insertLoan({
      toolId: ladder,
      borrower: "bob",
      startDate: "2026-11-08",
      endDate: "2026-11-12",
      status: "approved",
    });
    // Due back yesterday and not returned: still lent out.
    await insertLoan({
      toolId: saw,
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-09",
      status: "approved",
    });

    // Called signed out. toEqual fails on any extra field, such as an ID.
    expect(await pageOf(t.query(api.tools.listPublic, { ...allItems }))).toEqual([
      { name: "Drill", category: "Power tools", photoUrl: null },
    ]);
  });

  test("signed-out visitors can call it", async () => {
    const { t } = await neighborhood();
    expect(await pageOf(t.query(api.tools.listPublic, { ...allItems }))).toEqual([
      { name: "Drill", category: "Power tools", photoUrl: null },
    ]);
  });

  test("a tool with only a future, pending or returned loan is listed", async () => {
    const { t, insertLoan } = await neighborhood();
    await insertLoan({
      borrower: "bob",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "approved",
    });
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-10",
      endDate: "2026-11-11",
      status: "pending",
    });
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-05",
      status: "returned",
    });
    expect(await pageOf(t.query(api.tools.listPublic, { ...allItems }))).toHaveLength(1);
  });

  test("signed in, an overdue drill shows as overdue, with only its future bookings", async () => {
    const { bob, insertLoan } = await neighborhood();
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "approved",
    });

    const [drill] = await pageOf(bob.query(api.tools.listAll, { ...allItems }));
    expect(drill).toMatchObject({
      name: "Drill",
      isMine: false,
      ownerFirstName: "Alice",
      availableToday: false,
      overdue: true,
      // The overdue loan's dates are past; it blocks the tool until returned.
      booked: [{ startDate: "2026-11-20", endDate: "2026-11-21" }],
    });
    expect(drill).not.toHaveProperty("ownerEmail");
  });

  test("a page holds at most 50 items, whatever size the caller asks for", async () => {
    const { t, ids } = await neighborhood();
    // Inserted directly: the limit of 10 listings per user would stop create.
    await t.run(async (ctx) => {
      for (let i = 0; i < 60; i++) {
        await ctx.db.insert("tools", { ...drillFields, ownerId: ids.bob, name: `Tool ${i}` });
      }
    });
    const huge = { paginationOpts: { numItems: 1_000_000_000, cursor: null } };

    const page = await t.query(api.tools.listPublic, huge);
    expect(page.page).toHaveLength(MAX_PAGE_SIZE);
    expect(page.isDone).toBe(false);
  });

  test("the lists come one page at a time", async () => {
    const { t, alice, bob } = await neighborhood();
    await alice.mutation(api.tools.create, { ...drillFields, name: "Saw" });
    await alice.mutation(api.tools.create, { ...drillFields, name: "Rake", category: "Garden" });
    const one = { paginationOpts: { numItems: 2, cursor: null } };

    const first = await bob.query(api.tools.listAll, one);
    expect(first.page).toHaveLength(2);
    expect(first.isDone).toBe(false);
    const rest = await bob.query(api.tools.listAll, {
      paginationOpts: { numItems: 2, cursor: first.continueCursor },
    });
    expect([...first.page, ...rest.page].map((tool) => tool.name).sort()).toEqual([
      "Drill",
      "Rake",
      "Saw",
    ]);
    expect(rest.isDone).toBe(true);

    expect((await t.query(api.tools.listPublic, one)).page).toHaveLength(2);
    expect((await alice.query(api.tools.listMine, one)).page).toHaveLength(2);
  });

  test("the signed-in list filters by category", async () => {
    const { alice, bob } = await neighborhood();
    await alice.mutation(api.tools.create, { ...drillFields, name: "Rake", category: "Garden" });
    const garden = await pageOf(bob.query(api.tools.listAll, { ...allItems, category: "Garden" }));
    expect(garden.map((tool) => tool.name)).toEqual(["Rake"]);
    expect(await pageOf(bob.query(api.tools.listAll, { ...allItems }))).toHaveLength(2);
  });

  test("the signed-in list searches tool names, within a category, active tools only", async () => {
    const { alice, bob } = await neighborhood();
    // The fixture's "Drill" is Alice's, in Power tools.
    await alice.mutation(api.tools.create, { ...drillFields, name: "Drill press" });
    await alice.mutation(api.tools.create, {
      ...drillFields,
      name: "Hand drill",
      category: "Hand tools",
    });
    const rake = await alice.mutation(api.tools.create, {
      ...drillFields,
      name: "Rake",
      category: "Garden",
    });
    const names = async (args: { search?: string; category?: "Hand tools" | "Garden" }) =>
      (await pageOf(bob.query(api.tools.listAll, { ...allItems, ...args })))
        .map((tool) => tool.name)
        .sort();

    expect(await names({ search: "drill" })).toEqual(["Drill", "Drill press", "Hand drill"]);
    // The last word may be the start of one, as typed.
    expect(await names({ search: "  dri " })).toEqual(["Drill", "Drill press", "Hand drill"]);
    expect(await names({ search: "drill", category: "Hand tools" })).toEqual(["Hand drill"]);
    expect(await names({ search: "saw" })).toEqual([]);
    // An empty search is no search.
    expect(await names({ search: " " })).toHaveLength(4);

    await alice.mutation(api.tools.remove, { toolId: rake });
    expect(await names({ search: "rake" })).toEqual([]);
  });

  test("the signed-in list can keep only the tools available today", async () => {
    const { alice, bob, insertLoan } = await neighborhood();
    const press = await alice.mutation(api.tools.create, { ...drillFields, name: "Drill press" });
    // The fixture's drill is lent out today; the press has only a future loan.
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-09",
      endDate: "2026-11-12",
      status: "approved",
    });
    await insertLoan({
      toolId: press,
      borrower: "carol",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "approved",
    });
    const names = async (args: { search?: string; availableToday?: boolean }) =>
      (await pageOf(bob.query(api.tools.listAll, { ...allItems, ...args }))).map(
        (tool) => tool.name,
      );

    expect(await names({ availableToday: true })).toEqual(["Drill press"]);
    expect(await names({ search: "drill", availableToday: true })).toEqual(["Drill press"]);
    expect((await names({ availableToday: false })).sort()).toEqual(["Drill", "Drill press"]);
  });
});

describe("the tool page", () => {
  test("a signed-in user sees one tool as All tools shows it, with its bookings", async () => {
    const { bob, drill, insertLoan } = await neighborhood();
    await insertLoan({
      borrower: "carol",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    const tool = await bob.query(api.tools.get, { toolId: drill });
    const listed = first(await pageOf(bob.query(api.tools.listAll, { ...allItems })));
    expect(tool).toEqual(listed);
    expect(tool).toMatchObject({
      name: "Drill",
      ownerFirstName: "Alice",
      isMine: false,
      availableToday: true,
      booked: [{ startDate: "2026-11-15", endDate: "2026-11-17" }],
    });
  });

  test("a removed tool, or an address that names no tool, shows nothing", async () => {
    const { alice, bob, drill } = await neighborhood();
    await alice.mutation(api.tools.remove, { toolId: drill });
    expect(await bob.query(api.tools.get, { toolId: drill })).toBeNull();
    expect(await bob.query(api.tools.get, { toolId: "not-a-tool" })).toBeNull();
  });

  test("signed out, a tool's page is refused (RULE-001)", async () => {
    const { t, drill } = await neighborhood();
    await expect(t.query(api.tools.get, { toolId: drill })).rejects.toThrow("Sign in to continue.");
  });
});

describe("RULE-006: listing fields are checked in Convex", () => {
  test("a made-up category or a 1,000-character description is rejected, and nothing is saved", async () => {
    const { t, alice } = await neighborhood();
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, category: "Weapons" } as never),
    ).rejects.toThrow();
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, description: "x".repeat(1000) }),
    ).rejects.toThrow("Keep the description to 280 characters or fewer.");
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(1);
  });

  test("names up to 80 characters, descriptions up to 280, both required", async () => {
    const { alice } = await neighborhood();
    await alice.mutation(api.tools.create, {
      ...drillFields,
      name: "n".repeat(80),
      description: "d".repeat(280),
    });
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, name: "n".repeat(81) }),
    ).rejects.toThrow("Keep the name to 80 characters or fewer.");
    await expect(alice.mutation(api.tools.create, { ...drillFields, name: "   " })).rejects.toThrow(
      "Give the tool a name.",
    );
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, description: "" }),
    ).rejects.toThrow("Add a short description.");
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, condition: "Broken" } as never),
    ).rejects.toThrow();
  });

  test("edits are checked the same way, and spaces around values are trimmed", async () => {
    const { alice, drill } = await neighborhood();
    await expect(
      alice.mutation(api.tools.update, { toolId: drill, ...drillFields, name: "n".repeat(81) }),
    ).rejects.toThrow("Keep the name to 80 characters or fewer.");
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, name: "  Drill  " });
    expect(first(await pageOf(alice.query(api.tools.listMine, { ...allItems }))).name).toBe(
      "Drill",
    );
  });

  test("no control or direction-changing characters, except line breaks in a description", async () => {
    const { t, alice, drill } = await neighborhood();
    const inName = "Use letters, numbers and punctuation only in the name.";
    const inDescription =
      "Use letters, numbers, punctuation and line breaks only in the description.";
    // A line break, a tab, a bell, and U+202E, which shows what follows it reversed.
    for (const name of ["Drill\nNew", "Drill\tNew", "Drill\u0007", "Drill \u202Elpm.exe"]) {
      await expect(alice.mutation(api.tools.create, { ...drillFields, name })).rejects.toThrow(
        inName,
      );
    }
    // A null, a next-line from the C1 range, and text isolated in another direction.
    for (const description of ["Two batteries\u0000", "Good\u0085drill", "Ask \u2066first\u2069"]) {
      await expect(
        alice.mutation(api.tools.create, { ...drillFields, description }),
      ).rejects.toThrow(inDescription);
    }
    await expect(
      alice.mutation(api.tools.update, { toolId: drill, ...drillFields, name: "Drill\u202E" }),
    ).rejects.toThrow(inName);
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(1);

    // Line breaks in a description, accents, other scripts and emoji, joined
    // ones included, are fine.
    await alice.mutation(api.tools.create, {
      ...drillFields,
      name: "Perceuse à percussion 🔧",
      description: "Two batteries.\nCharger included.\r\nAsk first.",
    });
    await alice.mutation(api.tools.create, { ...drillFields, name: "مثقاب 👩‍🔧 ドリル" });
    expect(await t.run((ctx) => ctx.db.query("tools").collect())).toHaveLength(3);
  });
});

describe("RULE-007: removing a listing hides it and keeps its history", () => {
  test("the scenario: future requests are cancelled and notified, the current loan stays", async () => {
    const { t, alice, bob, carol, drill, insertLoan, loan, notifications } = await neighborhood();
    const current = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-08",
      endDate: "2026-11-12",
      status: "approved",
    });
    const later = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-25",
      endDate: "2026-11-26",
      status: "approved",
    });
    const pending = await insertLoan({
      borrower: "carol",
      startDate: "2026-11-20",
      endDate: "2026-11-21",
      status: "pending",
    });

    await alice.mutation(api.tools.remove, { toolId: drill });

    expect(await pageOf(t.query(api.tools.listPublic, { ...allItems }))).toEqual([]);
    expect(await pageOf(carol.query(api.tools.listAll, { ...allItems }))).toEqual([]);
    expect(await pageOf(alice.query(api.tools.listMine, { ...allItems }))).toEqual([]);

    expect((await loan(current)).status).toBe("approved");
    expect((await loan(later)).status).toBe("cancelled");
    expect((await loan(pending)).status).toBe("cancelled");
    expect(await notifications()).toEqual([
      ["request_cancelled_listing_removed", "bob@example.com"],
      ["request_cancelled_listing_removed", "carol@example.com"],
    ]);

    // Nothing is deleted, and the loan in progress is still tracked.
    expect(await t.run((ctx) => ctx.db.get("tools", drill))).toMatchObject({ name: "Drill" });
    setToday("2026-11-13");
    const bobsLoans = await pageOf(bob.query(api.loans.listMine, { ...allItems }));
    expect(bobsLoans.find((l) => l._id === current)).toMatchObject({
      toolName: "Drill",
      overdue: true,
    });
  });

  test("a removed listing can't be edited, removed again or requested", async () => {
    const { alice, bob, drill } = await neighborhood();
    await alice.mutation(api.tools.remove, { toolId: drill });
    await expect(
      alice.mutation(api.tools.update, { toolId: drill, ...drillFields }),
    ).rejects.toThrow("This listing no longer exists.");
    await expect(alice.mutation(api.tools.remove, { toolId: drill })).rejects.toThrow(
      "This listing no longer exists.",
    );
    await expect(
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: "2026-11-12",
        endDate: "2026-11-13",
      }),
    ).rejects.toThrow("This tool is no longer listed.");
  });
});
