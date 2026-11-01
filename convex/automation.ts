import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { isCalendarDate, isOverdue, todayUtc } from "./lib/dates";

// What the HTTP endpoints for n8n read and write (convex/http.ts). Internal,
// so only those endpoints, after checking the signature, can call them.

export const reminderKey = (loanId: string, day: string) => `reminder:${loanId}:${day}`;

/** Overdue loans with no reminder recorded today (RULE-013, RULE-017). */
async function unremindedOverdueLoans(ctx: QueryCtx, today: string) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_status", (q) => q.eq("status", "approved"))
    .collect();
  const result = [];
  for (const loan of approved) {
    if (!isOverdue(loan, today)) {
      continue;
    }
    const reminded = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("key", reminderKey(loan._id, today)))
      .unique();
    if (reminded === null) {
      result.push(loan);
    }
  }
  return result;
}

/**
 * Overdue loans not yet reminded today, with only what a reminder needs
 * (RULE-015). A loan of a removed listing is still included while it is out
 * (RULE-007).
 */
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx) => {
    const result = [];
    for (const loan of await unremindedOverdueLoans(ctx, todayUtc())) {
      const borrower = await ctx.db.get("users", loan.borrowerId);
      const tool = await ctx.db.get("tools", loan.toolId);
      if (borrower === null || tool === null) {
        continue;
      }
      result.push({
        loanId: loan._id,
        borrowerEmail: borrower.email,
        borrowerFirstName: borrower.firstName ?? null,
        toolName: tool.name,
        endDate: loan.endDate,
      });
    }
    return result;
  },
});

/**
 * Run daily at 09:20 UTC (crons.ts), over an hour after n8n's reminder run. n8n
 * doesn't catch up a scheduled run it missed, while it was down for example,
 * so overdue loans still without today's reminder are reported as a failure,
 * once a day, where admins see them (RULE-018). With no overdue loan, a
 * missed run harms no one and nothing is reported.
 */
export const checkReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const key = `failure:reminders:${today}`;
    const missed = await unremindedOverdueLoans(ctx, today);
    const reported = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (missed.length === 0 || reported !== null) {
      return null;
    }
    const loans = missed.length === 1 ? "1 overdue loan" : `${missed.length} overdue loans`;
    await ctx.db.insert("automationEvents", {
      key,
      kind: "failure",
      detail: `LendLoop: Overdue reminders · ${loans} had no reminder by 09:20 UTC. Check that n8n is running, then run the workflow by hand.`,
    });
    return null;
  },
});

/**
 * Records a write-back from n8n. A second write with the same key changes
 * nothing and still succeeds (RULE-017). Keys:
 * - notification: the event ID that Convex sent;
 * - reminder: `reminder:<loanId>:<YYYY-MM-DD>`;
 * - failure: chosen by the error workflow, such as `failure:<execution ID>`.
 */
export const recordEvent = internalMutation({
  args: {
    key: v.string(),
    kind: v.union(v.literal("notification"), v.literal("reminder"), v.literal("failure")),
    loanId: v.optional(v.string()),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, { key, kind, loanId, detail }) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (existing !== null) {
      return "duplicate" as const;
    }

    if (kind === "notification") {
      const outboxId = ctx.db.normalizeId("outbox", key);
      const row = outboxId && (await ctx.db.get("outbox", outboxId));
      if (!row) {
        throw new ConvexError("A notification's key must be an event ID sent by Convex.");
      }
      await ctx.db.insert("automationEvents", { key, kind, loanId: row.loanId });
    } else if (kind === "reminder") {
      const id = loanId === undefined ? null : ctx.db.normalizeId("loans", loanId);
      const loan = id && (await ctx.db.get("loans", id));
      const day = key.split(":")[2] ?? "";
      if (!loan || key !== reminderKey(loan._id, day) || !isCalendarDate(day)) {
        throw new ConvexError(
          "A reminder needs its loan ID and the key reminder:<loanId>:<YYYY-MM-DD>.",
        );
      }
      await ctx.db.insert("automationEvents", { key, kind, loanId: loan._id });
    } else {
      if (!detail || key.length > 200) {
        throw new ConvexError("A failure needs a detail and a key of at most 200 characters.");
      }
      await ctx.db.insert("automationEvents", { key, kind, detail: detail.slice(0, 1000) });
    }
    return "recorded" as const;
  },
});
