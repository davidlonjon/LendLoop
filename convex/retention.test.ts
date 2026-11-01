import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { allItems, first, freezeToday, neighborhood, pageOf, setToday } from "./test.fixtures";

freezeToday("2026-10-01");

type World = Awaited<ReturnType<typeof neighborhood>>;

/** A notification for Bob's loan of the drill, in the given state. */
async function notification(world: World, status: Doc<"outbox">["status"]) {
  const loanId = await world.insertLoan({
    borrower: "bob",
    startDate: "2026-10-05",
    endDate: "2026-10-06",
    status: "approved",
  });
  const outboxId = await world.t.run((ctx) =>
    ctx.db.insert("outbox", {
      loanId,
      type: "request_approved",
      payload: {
        recipientEmail: "bob@example.com",
        recipientFirstName: "Bob",
        toolName: "Drill",
        startDate: "2026-10-05",
        endDate: "2026-10-06",
        status: "approved",
      },
      status,
      attempts: status === "pending" ? 0 : status === "failed" ? 5 : 1,
    }),
  );
  return { loanId, outboxId };
}

const row = (world: World, outboxId: Id<"outbox">) =>
  world.t.run(async (ctx) => (await ctx.db.get("outbox", outboxId))!);
const clear = (world: World) => world.t.mutation(internal.outbox.clearOldRecipients, {});

describe("RULE-021: notifications forget their recipient after 30 days", () => {
  test("the scenario: after 30 days, a delivered or failed notification loses the email and first name, and keeps the rest", async () => {
    const world = await neighborhood();
    const delivered = await notification(world, "delivered");
    const failed = await notification(world, "failed");
    const pending = await notification(world, "pending");
    await world.t.run((ctx) =>
      ctx.db.insert("automationEvents", {
        key: delivered.outboxId,
        kind: "notification",
        loanId: delivered.loanId,
      }),
    );

    // 29 days later, nothing changes.
    setToday("2026-10-30");
    await clear(world);
    expect((await row(world, delivered.outboxId)).payload.recipientEmail).toBe("bob@example.com");

    // Two days later, the email and first name are gone from both.
    setToday("2026-11-01");
    await clear(world);
    for (const { outboxId } of [delivered, failed]) {
      const cleared = await row(world, outboxId);
      expect(cleared.payload).toEqual({
        toolName: "Drill",
        startDate: "2026-10-05",
        endDate: "2026-10-06",
        status: "approved",
      });
      expect(cleared).toMatchObject({ type: "request_approved", clearedAt: Date.now() });
    }
    expect((await row(world, delivered.outboxId)).status).toBe("delivered");
    expect((await row(world, failed.outboxId)).status).toBe("failed");
    // One still being delivered keeps them until it is delivered or fails.
    expect((await row(world, pending.outboxId)).payload.recipientEmail).toBe("bob@example.com");

    // The activity line and the admin view still read what they need.
    const mine = await pageOf(world.bob.query(api.loans.listMine, { ...allItems }));
    const activity = mine.find((loan) => loan._id === delivered.loanId)?.activity;
    expect(activity?.map((a) => a.label)).toEqual(["Approval email sent to the borrower"]);
    const failures = await world.dana.query(api.admin.listFailedAutomations, {});
    expect(first(failures).summary).toBe("Approval email to the borrower · Drill");
  });

  test("a cleared failed delivery can't be retried", async () => {
    const world = await neighborhood();
    const { outboxId } = await notification(world, "failed");
    setToday("2026-11-01");
    await clear(world);
    await expect(world.dana.mutation(api.admin.retryDelivery, { outboxId })).rejects.toThrow(
      "This delivery is more than 30 days old, so its recipient's details were cleared.",
    );
    expect((await row(world, outboxId)).status).toBe("failed");
  });

  test("a large backlog is cleared in batches, each run scheduling the next", async () => {
    const world = await neighborhood();
    const ids: Id<"outbox">[] = [];
    for (let i = 0; i < 250; i++) {
      ids.push((await notification(world, i % 2 === 0 ? "delivered" : "failed")).outboxId);
    }
    setToday("2026-11-01");
    await clear(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    const rows = await world.t.run((ctx) => ctx.db.query("outbox").collect());
    expect(rows).toHaveLength(250);
    expect(rows.every((r) => r.payload.recipientEmail === undefined && r.clearedAt)).toBe(true);
  });
});
