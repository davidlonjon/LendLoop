import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { isCalendarDate, isOverdue, rangesOverlap, todayUtc } from "./lib/dates";
import { MAX_PENDING_REQUESTS, requestGroupValidator } from "./lib/model";
import { views } from "./lib/views";
import {
  describeLoan,
  firstNameOf,
  clashWithApprovedLoans,
  getLoan,
  groupStatus,
  hasOverdueLoan,
  inGroup,
  NOT_RETURNED,
  notify,
  setStatus,
} from "./lib/loans";

/**
 * A borrow request (RULE-009), within the limit of pending requests per
 * borrower (RULE-020). The lender is notified (RULE-014).
 */
export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get("tools", toolId);
    if (tool === null || tool.removedAt !== undefined) {
      throw new ConvexError("This tool is no longer listed.");
    }
    if (tool.ownerId === me._id) {
      throw new ConvexError("You can't borrow your own tool.");
    }
    if (!isCalendarDate(startDate) || !isCalendarDate(endDate)) {
      throw new ConvexError("Dates must be real days, written YYYY-MM-DD.");
    }
    if (startDate < todayUtc()) {
      throw new ConvexError("The start date can't be in the past.");
    }
    if (endDate < startDate) {
      throw new ConvexError("The end date can't be before the start date.");
    }
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_borrower_and_status", (q) =>
        q.eq("borrowerId", me._id).eq("status", "pending"),
      )
      .take(MAX_PENDING_REQUESTS);
    if (pending.length >= MAX_PENDING_REQUESTS) {
      throw new ConvexError(
        `You have ${MAX_PENDING_REQUESTS} pending requests, the most allowed. Cancel a request or wait for answers.`,
      );
    }
    const clash = await clashWithApprovedLoans(ctx, toolId, { startDate, endDate });
    if (clash === "overdue") {
      throw new ConvexError(NOT_RETURNED);
    }
    if (clash === "overlap") {
      throw new ConvexError("Those dates overlap an approved loan of this tool.");
    }
    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerId: me._id,
      lenderId: tool.ownerId,
      startDate,
      endDate,
      status: "pending",
      statusChangedAt: Date.now(),
    });
    await notify(ctx, loanId, "request_created");
    return loanId;
  },
});

/**
 * The lender approves a pending request before its start date, unless its
 * dates clash with an approved loan or the tool is overdue. Every other
 * pending request for the tool with overlapping dates is declined, in the
 * same transaction (RULE-010).
 */
export const approve = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.lenderId !== me._id) {
      throw new ConvexError("Only the lender can approve this request.");
    }
    if (loan.status === "pending" && loan.startDate < todayUtc()) {
      throw new ConvexError(
        "This request's start date has passed. The borrower can send a new one.",
      );
    }
    if (loan.status === "pending") {
      // A pending request for an overdue tool stays pending: the lender can
      // decline it, or approve it once the tool is marked returned.
      const clash = await clashWithApprovedLoans(ctx, loan.toolId, loan);
      if (clash === "overdue") {
        throw new ConvexError(NOT_RETURNED);
      }
      if (clash === "overlap") {
        throw new ConvexError("These dates now overlap an approved loan of this tool.");
      }
    }
    await setStatus(ctx, loan, "approved");
    await notify(ctx, loan._id, "request_approved");

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_and_status", (q) => q.eq("toolId", loan.toolId).eq("status", "pending"))
      .collect();
    for (const other of pending) {
      if (rangesOverlap(other, loan)) {
        await setStatus(ctx, other, "declined");
        await notify(ctx, other._id, "request_declined_overlap");
      }
    }
    return null;
  },
});

/** The lender declines a pending request (RULE-010). */
export const decline = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.lenderId !== me._id) {
      throw new ConvexError("Only the lender can decline this request.");
    }
    await setStatus(ctx, loan, "declined");
    await notify(ctx, loan._id, "request_declined");
    return null;
  },
});

/** The borrower cancels while pending, or approved and not yet started (RULE-011). */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.borrowerId !== me._id) {
      throw new ConvexError("Only the borrower can cancel this request.");
    }
    if (loan.status === "approved" && loan.startDate <= todayUtc()) {
      throw new ConvexError("This loan has started, so it can't be cancelled.");
    }
    await setStatus(ctx, loan, "cancelled");
    await notify(ctx, loan._id, "request_cancelled_by_borrower");
    return null;
  },
});

/** The lender marks a started loan returned; the borrower can't (RULE-012). */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.lenderId !== me._id) {
      throw new ConvexError("Only the lender can mark this loan returned.");
    }
    if (loan.status === "approved" && loan.startDate > todayUtc()) {
      throw new ConvexError("This loan hasn't started yet.");
    }
    await setStatus(ctx, loan, "returned");
    await notify(ctx, loan._id, "loan_returned");
    return null;
  },
});

/**
 * "My requests": the caller's requests as a borrower, one page at a time,
 * in one group if given (pending, approved or past). Newest first within each
 * status, so past requests come returned, then declined, then cancelled.
 */
export const listMine = query({
  args: { group: v.optional(requestGroupValidator), paginationOpts: paginationOptsValidator },
  returns: views.myRequests,
  handler: async (ctx, { group, paginationOpts }) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const status = groupStatus(group);
    const requests = ctx.db.query("loans").withIndex("by_borrower_and_status", (q) => {
      const mine = q.eq("borrowerId", me._id);
      return status ? mine.eq("status", status) : mine;
    });
    const result = await inGroup(requests, group, today).order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (loan) => ({
          ...(await describeLoan(ctx, loan, today)),
          lenderFirstName: await firstNameOf(ctx, loan.lenderId),
        })),
      ),
    };
  },
});

/**
 * "Incoming requests": requests for the caller's tools, one page at a time,
 * grouped and ordered as in listMine.
 */
export const listIncoming = query({
  args: { group: v.optional(requestGroupValidator), paginationOpts: paginationOptsValidator },
  returns: views.incomingRequests,
  handler: async (ctx, { group, paginationOpts }) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const status = groupStatus(group);
    const requests = ctx.db.query("loans").withIndex("by_lender_and_status", (q) => {
      const mine = q.eq("lenderId", me._id);
      return status ? mine.eq("status", status) : mine;
    });
    const result = await inGroup(requests, group, today).order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (loan) => ({
          ...(await describeLoan(ctx, loan, today)),
          borrowerFirstName: await firstNameOf(ctx, loan.borrowerId),
          // A pending request can't be approved while the tool is overdue (RULE-010).
          toolOverdue: loan.status === "pending" && (await hasOverdueLoan(ctx, loan.toolId, today)),
        })),
      ),
    };
  },
});

// Pending requests counted for the navigation, at most; it shows "99+" above.
const MAX_COUNTED = 100;

/**
 * For the navigation, numbers only: how many requests for the caller's tools
 * wait for their answer, and how many of the caller's loans are overdue
 * (RULE-013).
 */
export const counts = query({
  args: {},
  returns: views.navCounts,
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const incomingPending = await ctx.db
      .query("loans")
      .withIndex("by_lender_and_status", (q) => q.eq("lenderId", me._id).eq("status", "pending"))
      .take(MAX_COUNTED);
    // The caller's current and upcoming loans.
    const myApproved = await ctx.db
      .query("loans")
      .withIndex("by_borrower_and_status", (q) =>
        q.eq("borrowerId", me._id).eq("status", "approved"),
      )
      .collect();
    return {
      incomingPending: incomingPending.length,
      myOverdue: myApproved.filter((loan) => isOverdue(loan, today)).length,
    };
  },
});
