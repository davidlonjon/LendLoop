import { convexTest } from "convex-test";
import { afterEach, beforeEach, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import schema from "./schema";
import { modules } from "./test.setup";

// The cast of docs/scenarios.md: Alice owns a drill, Bob borrows it, Carol is
// another user and Dana is an admin. Today is 2026-11-10.
export const TODAY = "2026-11-10";

/** Pagination options that read a whole list in one page, for tests. */
export const allItems = { paginationOpts: { numItems: 1000, cursor: null } };

/** The items of a paginated list read with allItems. */
export async function pageOf<T>(result: Promise<{ page: T[] }>): Promise<T[]> {
  return (await result).page;
}

/** The first item of a list, failing the test when the list is empty. */
export function first<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) {
    throw new Error("Expected at least one item, got an empty list.");
  }
  return item;
}

/**
 * Freezes the clock at noon UTC on the given day for every test in the file.
 * Timers are fake too, so scheduled functions, such as outbox deliveries, run
 * only when a test advances them.
 */
export function freezeToday(day = TODAY) {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${day}T12:00:00Z`));
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

export function setToday(day: string) {
  vi.setSystemTime(new Date(`${day}T12:00:00Z`));
}

const issuer = "https://clerk.example.test";
const identity = (name: string) => ({
  issuer,
  subject: `user_${name.toLowerCase()}`,
  email: `${name.toLowerCase()}@example.com`,
  givenName: name,
});

export const drillFields = {
  name: "Drill",
  category: "Power tools",
  condition: "Good",
  description: "18V cordless drill with two batteries.",
} as const;

export async function neighborhood() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity(identity("Alice"));
  const bob = t.withIdentity(identity("Bob"));
  const carol = t.withIdentity(identity("Carol"));
  const dana = t.withIdentity(identity("Dana"));
  for (const person of [alice, bob, carol, dana]) {
    await person.mutation(api.users.ensureCurrent, {});
  }
  await t.mutation(internal.users.setRole, { email: "dana@example.com", role: "admin" });
  const drill = await alice.mutation(api.tools.create, drillFields);

  const userId = async (name: string) =>
    await t.run(async (ctx) => {
      const user = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", `${name.toLowerCase()}@example.com`))
        .unique();
      return user!._id;
    });
  const ids = {
    alice: await userId("Alice"),
    bob: await userId("Bob"),
    carol: await userId("Carol"),
    dana: await userId("Dana"),
  };

  /**
   * Inserts a request directly, for states the functions can't create on
   * TODAY, such as a loan that started in the past.
   */
  async function insertLoan(loan: {
    toolId?: Id<"tools">;
    borrower: keyof typeof ids;
    startDate: string;
    endDate: string;
    status: Doc<"loans">["status"];
  }) {
    return await t.run(async (ctx) => {
      const toolId = loan.toolId ?? drill;
      const tool = (await ctx.db.get("tools", toolId))!;
      return await ctx.db.insert("loans", {
        toolId,
        borrowerId: ids[loan.borrower],
        lenderId: tool.ownerId,
        startDate: loan.startDate,
        endDate: loan.endDate,
        status: loan.status,
        statusChangedAt: Date.now(),
      });
    });
  }

  const loan = async (loanId: Id<"loans">) =>
    await t.run(async (ctx) => (await ctx.db.get("loans", loanId))!);

  /** Every notification in the outbox, and one by its ID. */
  const outbox = async () => await t.run((ctx) => ctx.db.query("outbox").collect());
  const outboxRow = async (outboxId: Id<"outbox">) =>
    await t.run(async (ctx) => (await ctx.db.get("outbox", outboxId))!);

  /** Notifications recorded so far, as [type, recipient email]. */
  const notifications = async () =>
    (await outbox()).map((row) => [row.type, row.payload.recipientEmail] as const);

  return {
    t,
    alice,
    bob,
    carol,
    dana,
    ids,
    drill,
    insertLoan,
    loan,
    outbox,
    outboxRow,
    notifications,
  };
}

export type World = Awaited<ReturnType<typeof neighborhood>>;
