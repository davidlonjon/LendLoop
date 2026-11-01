import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { recordAudit } from "./lib/audit";
import { requireAdmin } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { describeLoan, emailName, firstNameOf } from "./lib/loans";
import { MAX_ATTEMPTS } from "./lib/outbox";

// An admin's three extra powers (RULE-003): remove any listing (tools.remove),
// view all loans, and mark or unmark a lender as Trusted Lender. Using a power
// on someone else is recorded in the audit log, which admins read here
// (RULE-019).

/** Everyone who has listed a tool, so an admin can pick a lender to mark. */
export const listLenders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const activeListings = new Map<Id<"users">, number>();
    for (const tool of await ctx.db.query("tools").collect()) {
      const count = activeListings.get(tool.ownerId) ?? 0;
      activeListings.set(tool.ownerId, count + (tool.removedAt === undefined ? 1 : 0));
    }
    const lenders = await Promise.all(
      [...activeListings].map(async ([userId, count]) => {
        const user = await ctx.db.get("users", userId);
        return user === null
          ? null
          : {
              _id: user._id,
              firstName: user.firstName ?? null,
              // Admins need the email to tell two neighbors with the same first name apart.
              email: user.email,
              trustedLender: user.trustedLender,
              activeListings: count,
            };
      }),
    );
    return lenders.filter((lender) => lender !== null);
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const me = await requireAdmin(ctx);
    const user = await ctx.db.get("users", userId);
    if (user === null) {
      throw new ConvexError("This user doesn't exist.");
    }
    if (user.trustedLender !== trusted) {
      await ctx.db.patch("users", userId, { trustedLender: trusted });
      await recordAudit(ctx, {
        actorId: me._id,
        action: trusted ? "trusted_lender_marked" : "trusted_lender_unmarked",
        targetUserId: userId,
      });
    }
    return null;
  },
});

/**
 * The 50 latest audit log entries, newest first (RULE-019). People appear by
 * first name only, and the listing by its name.
 */
export const listAuditLog = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const entries = await ctx.db.query("auditLog").order("desc").take(50);
    return await Promise.all(
      entries.map(async (entry) => ({
        _id: entry._id,
        at: entry._creationTime,
        action: entry.action,
        byOperator: entry.actorId === undefined,
        actorFirstName: entry.actorId === undefined ? null : await firstNameOf(ctx, entry.actorId),
        targetFirstName: await firstNameOf(ctx, entry.targetUserId),
        toolName:
          entry.toolId === undefined
            ? null
            : ((await ctx.db.get("tools", entry.toolId))?.name ?? null),
      })),
    );
  },
});

/** Every loan, current or past: approved and returned requests. */
export const listLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const loans = [
      ...(await ctx.db
        .query("loans")
        .withIndex("by_status", (q) => q.eq("status", "approved"))
        .collect()),
      ...(await ctx.db
        .query("loans")
        .withIndex("by_status", (q) => q.eq("status", "returned"))
        .collect()),
    ].sort((a, b) => b.startDate.localeCompare(a.startDate));
    return await Promise.all(
      loans.map(async (loan) => ({
        ...(await describeLoan(ctx, loan, today)),
        lenderFirstName: await firstNameOf(ctx, loan.lenderId),
        borrowerFirstName: await firstNameOf(ctx, loan.borrowerId),
      })),
    );
  },
});

/**
 * Automations that failed or are being retried, newest first (RULE-018):
 * deliveries from Convex to n8n, and n8n runs reported by its error workflow.
 * Deliveries name the event and the tool, not the recipient.
 */
export const listFailedAutomations = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const deliveries = [
      ...(await ctx.db
        .query("outbox")
        .withIndex("by_status", (q) => q.eq("status", "failed"))
        .order("desc")
        .take(50)),
      ...(await ctx.db
        .query("outbox")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .order("desc")
        // eslint-disable-next-line @convex-dev/no-filter-in-query -- Pending rows are only the deliveries in flight, so the index keeps this scan short.
        .filter((q) => q.gt(q.field("attempts"), 0))
        .take(50)),
    ];
    const failedDeliveries = await Promise.all(
      deliveries.map(async (row) => {
        const loan = await ctx.db.get("loans", row.loanId);
        return {
          _id: row._id as string,
          source: "delivery" as const,
          state: row.status === "failed" ? ("failed" as const) : ("retrying" as const),
          at: row._creationTime,
          summary: `${emailName(row.type)} · ${row.payload.toolName}${loan ? ` (${loan.startDate} to ${loan.endDate})` : ""}`,
          error: row.lastError ?? null,
          attempts: `${row.attempts} of ${MAX_ATTEMPTS}`,
          nextAttemptAt: row.status === "pending" ? (row.nextAttemptAt ?? null) : null,
        };
      }),
    );
    const runs = await ctx.db
      .query("automationEvents")
      .withIndex("by_kind", (q) => q.eq("kind", "failure"))
      .order("desc")
      .take(50);
    const failedRuns = runs.map((event) => ({
      _id: event._id as string,
      source: "n8n" as const,
      state: "failed" as const,
      at: event._creationTime,
      summary: event.detail ?? "An n8n run failed.",
      error: null,
      attempts: null,
      nextAttemptAt: null,
    }));
    return [...failedDeliveries, ...failedRuns].sort((a, b) => b.at - a.at).slice(0, 50);
  },
});
