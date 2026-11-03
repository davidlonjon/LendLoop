import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { recordAudit } from "./lib/audit";
import { requireAdmin } from "./lib/auth";
import { isOverdue, todayUtc } from "./lib/dates";
import { describeLoan, emailName, firstNameOf, getLoan, recipientId } from "./lib/loans";
import { boundedPage } from "./lib/model";
import { MAX_ATTEMPTS, scheduleDelivery } from "./lib/outbox";
import { views } from "./lib/views";

// An admin's three extra powers over other people's data (RULE-003): remove
// any listing (tools.remove), view all loans, and mark or unmark a lender as
// Trusted Lender. Using a power on someone else is recorded in the audit log,
// which admins read here (RULE-019). The admin's tools for running the app are
// here too: the summary, failed automations and retrying a failed delivery
// (RULE-018).

/**
 * Everyone who has listed a tool, so an admin can pick a lender to mark, one
 * page of users at a time. Users who never listed a tool are left out, so a
 * page can hold fewer lenders than asked for.
 */
export const listLenders = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: views.lenders,
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db.query("users").paginate(boundedPage(paginationOpts));
    const page = [];
    for (const user of result.page) {
      const listed = await ctx.db
        .query("tools")
        .withIndex("by_owner_and_removed", (q) => q.eq("ownerId", user._id))
        .first();
      if (listed === null) {
        continue;
      }
      // At most 10 active listings per user (RULE-020).
      const active = await ctx.db
        .query("tools")
        .withIndex("by_owner_and_removed", (q) =>
          q.eq("ownerId", user._id).eq("removedAt", undefined),
        )
        .collect();
      page.push({
        _id: user._id,
        firstName: user.firstName ?? null,
        // Admins need the email to tell two neighbors with the same first name apart.
        email: user.email,
        trustedLender: user.trustedLender,
        activeListings: active.length,
      });
    }
    return { ...result, page };
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  returns: v.null(),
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
 * The audit log, newest first, one page at a time (RULE-019). People appear
 * by first name only, and the listing by its name.
 */
export const listAuditLog = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: views.auditLog,
  handler: async (ctx, { paginationOpts }) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("auditLog")
      .order("desc")
      .paginate(boundedPage(paginationOpts));
    const page = await Promise.all(
      result.page.map(async (entry) => ({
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
    return { ...result, page };
  },
});

// Failures counted for the summary, at most, of each kind; it shows "99+" above.
const MAX_COUNTED = 100;

/**
 * Counts for the top of the Admin page: overdue loans (RULE-013), failed
 * automations, and deliveries being retried (RULE-018), as listed below it.
 */
export const summary = query({
  args: {},
  returns: views.adminSummary,
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    // Every approved loan, current and upcoming, as for the overdue reminders.
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const failedDeliveries = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "failed"))
      .take(MAX_COUNTED);
    const failedRuns = await ctx.db
      .query("automationEvents")
      .withIndex("by_kind", (q) => q.eq("kind", "failure"))
      .take(MAX_COUNTED);
    const retrying = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      // eslint-disable-next-line @convex-dev/no-filter-in-query -- Pending rows are only the deliveries in flight, so the index keeps this scan short.
      .filter((q) => q.gt(q.field("attempts"), 0))
      .take(MAX_COUNTED);
    return {
      overdueLoans: approved.filter((loan) => isOverdue(loan, today)).length,
      failedAutomations: Math.min(failedDeliveries.length + failedRuns.length, MAX_COUNTED),
      retryingDeliveries: retrying.length,
    };
  },
});

/**
 * Sends a failed delivery to n8n again, from its first attempt and with the
 * same event ID (RULE-018). It emails someone, so it is recorded in the audit
 * log against the recipient and the tool (RULE-019).
 */
export const retryDelivery = mutation({
  args: { outboxId: v.id("outbox") },
  returns: v.null(),
  handler: async (ctx, { outboxId }) => {
    const admin = await requireAdmin(ctx);
    const row = await ctx.db.get("outbox", outboxId);
    if (row === null) {
      throw new ConvexError("This delivery doesn't exist.");
    }
    if (row.status !== "failed") {
      throw new ConvexError("Only a failed delivery can be retried.");
    }
    if (row.clearedAt !== undefined) {
      throw new ConvexError(
        "This delivery is more than 30 days old, so its recipient's details were cleared.",
      );
    }
    const loan = await getLoan(ctx, row.loanId);
    await ctx.db.patch("outbox", outboxId, {
      status: "pending",
      attempts: 0,
      nextAttemptAt: undefined,
      lastError: undefined,
    });
    await scheduleDelivery(ctx, outboxId, 0);
    await recordAudit(ctx, {
      actorId: admin._id,
      action: "delivery_retried",
      targetUserId: recipientId(loan, row.type),
      toolId: loan.toolId,
    });
    return null;
  },
});

/**
 * Every loan: current ones (approved, overdue included) or returned ones,
 * newest first, one page at a time.
 */
export const listLoans = query({
  args: {
    status: v.union(v.literal("approved"), v.literal("returned")),
    paginationOpts: paginationOptsValidator,
  },
  returns: views.adminLoans,
  handler: async (ctx, { status, paginationOpts }) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const result = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", status))
      .order("desc")
      .paginate(boundedPage(paginationOpts));
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (loan) => ({
          ...(await describeLoan(ctx, loan, today)),
          lenderFirstName: await firstNameOf(ctx, loan.lenderId),
          borrowerFirstName: await firstNameOf(ctx, loan.borrowerId),
        })),
      ),
    };
  },
});

/**
 * Automations that failed or are being retried, newest first (RULE-018):
 * deliveries from Convex to n8n, and n8n runs reported by its error workflow.
 * Deliveries name the event and the tool, not the recipient.
 */
export const listFailedAutomations = query({
  args: {},
  returns: views.failedAutomations,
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
          summary: `${emailName(row.type)} · ${row.payload.toolName}`,
          // Apart, for the page to write in the app's date format.
          dates: loan ? { startDate: loan.startDate, endDate: loan.endDate } : null,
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
      dates: null,
      error: null,
      attempts: null,
      nextAttemptAt: null,
    }));
    return [...failedDeliveries, ...failedRuns].sort((a, b) => b.at - a.at).slice(0, 50);
  },
});
