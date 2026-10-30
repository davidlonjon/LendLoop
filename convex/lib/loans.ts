import { ConvexError, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isLentOut, isOverdue, rangesOverlap } from "./dates";
import type { loanStatusValidator, notificationTypeValidator } from "./model";

type LoanStatus = Infer<typeof loanStatusValidator>;
type NotificationType = Infer<typeof notificationTypeValidator>;

// RULE-008. declined, cancelled and returned are final.
const NEXT_STATUSES: Record<LoanStatus, LoanStatus[]> = {
  pending: ["approved", "declined", "cancelled"],
  approved: ["returned", "cancelled"],
  declined: [],
  cancelled: [],
  returned: [],
};

/** Changes a request's status, refusing any change RULE-008 doesn't allow. */
export async function setStatus(ctx: MutationCtx, loan: Doc<"loans">, status: LoanStatus) {
  if (!NEXT_STATUSES[loan.status].includes(status)) {
    throw new ConvexError(`This request is ${loan.status}, so it can't become ${status}.`);
  }
  await ctx.db.patch(loan._id, { status, statusChangedAt: Date.now() });
}

export async function getLoan(ctx: QueryCtx, loanId: Id<"loans">): Promise<Doc<"loans">> {
  const loan = await ctx.db.get(loanId);
  if (loan === null) {
    throw new ConvexError("This request doesn't exist.");
  }
  return loan;
}

export async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
}

/** The approved loan that has the tool today, if any (RULE-005). */
export async function currentLoan(ctx: QueryCtx, toolId: Id<"tools">, today: string) {
  return (await approvedLoans(ctx, toolId)).find((loan) => isLentOut(loan, today)) ?? null;
}

export async function overlapsApprovedLoan(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  dates: { startDate: string; endDate: string },
) {
  return (await approvedLoans(ctx, toolId)).some((loan) => rangesOverlap(loan, dates));
}

// RULE-014: each event notifies the party who did not cause it.
const RECIPIENT: Record<NotificationType, "lender" | "borrower"> = {
  request_created: "lender",
  request_approved: "borrower",
  request_declined: "borrower",
  request_declined_overlap: "borrower",
  request_cancelled_by_borrower: "lender",
  request_cancelled_listing_removed: "borrower",
  loan_returned: "borrower",
};

/**
 * Records a notification in the outbox, in the caller's transaction, so it
 * exists only if the change is saved, and schedules its delivery to n8n
 * (decision 0005). Call it after the status change, so the payload carries
 * the new status. The payload holds only what the recipient needs (RULE-015).
 */
export async function notify(ctx: MutationCtx, loanId: Id<"loans">, type: NotificationType) {
  const loan = await getLoan(ctx, loanId);
  const tool = await ctx.db.get(loan.toolId);
  const recipient = await ctx.db.get(
    RECIPIENT[type] === "lender" ? loan.lenderId : loan.borrowerId,
  );
  if (tool === null || recipient === null) {
    throw new Error(`Loan ${loanId} points to a missing tool or user.`);
  }
  const outboxId = await ctx.db.insert("outbox", {
    loanId,
    type,
    payload: {
      recipientEmail: recipient.email,
      recipientFirstName: recipient.firstName,
      toolName: tool.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
    },
    status: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { outboxId });
}

/**
 * What a request list shows: the tool's name, the dates and the status. Each
 * list adds the first name of the other party, never an email.
 */
export async function describeLoan(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const tool = await ctx.db.get(loan.toolId);
  return {
    _id: loan._id,
    toolName: tool?.name ?? "Unknown tool",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: isOverdue(loan, today),
  };
}

export async function firstNameOf(ctx: QueryCtx, userId: Id<"users">) {
  return (await ctx.db.get(userId))?.firstName ?? null;
}
