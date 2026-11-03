import type { NamedTableInfo, Query } from "convex/server";
import { ConvexError, type Infer } from "convex/values";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isOverdue, rangesOverlap, todayUtc } from "./dates";
import type {
  loanStatusValidator,
  notificationTypeValidator,
  requestGroupValidator,
} from "./model";
import { scheduleDelivery } from "./outbox";
import { photoUrl } from "./photos";

type LoanStatus = Infer<typeof loanStatusValidator>;
type NotificationType = Infer<typeof notificationTypeValidator>;
type RequestGroup = Infer<typeof requestGroupValidator>;
type LoanQuery = Query<NamedTableInfo<DataModel, "loans">>;

/** The status a request group reads from an index: overdue loans are approved. */
export function groupStatus(group: RequestGroup | undefined): LoanStatus | undefined {
  if (group === "pending") return "pending";
  if (group === "overdue" || group === "approved") return "approved";
  return undefined;
}

/**
 * Keeps one group of a person's requests, read by status with groupStatus.
 * Without a group, every request.
 */
export function inGroup(requests: LoanQuery, group: RequestGroup | undefined, today: string) {
  /* eslint-disable @convex-dev/no-filter-in-query -- each filter skips few
     documents: the overdue group skips the person's current and upcoming
     loans, the approved group their overdue ones, and the past group, three
     statuses that aren't next to each other in the index, their pending
     requests (10 at most, RULE-020) and approved loans. */
  switch (group) {
    case "overdue":
      return requests.filter((q) => q.lt(q.field("endDate"), today));
    case "approved":
      return requests.filter((q) => q.gte(q.field("endDate"), today));
    case "past":
      return requests.filter((q) =>
        q.and(q.neq(q.field("status"), "pending"), q.neq(q.field("status"), "approved")),
      );
    case "pending":
    case undefined:
      return requests;
  }
  /* eslint-enable @convex-dev/no-filter-in-query */
}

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
  await ctx.db.patch("loans", loan._id, { status, statusChangedAt: Date.now() });
}

export async function getLoan(ctx: QueryCtx, loanId: Id<"loans">): Promise<Doc<"loans">> {
  const loan = await ctx.db.get("loans", loanId);
  if (loan === null) {
    throw new ConvexError("This request doesn't exist.");
  }
  return loan;
}

/**
 * Every overdue loan (RULE-013): approved, with an end date before today. The
 * index reads only these, not every approved loan.
 */
export async function allOverdueLoans(ctx: QueryCtx, today: string) {
  return await ctx.db
    .query("loans")
    .withIndex("by_status_and_end_date", (q) => q.eq("status", "approved").lt("endDate", today))
    .collect();
}

export async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_and_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
}

/**
 * Why these dates can't be booked, if they can't (RULE-009, RULE-010): an
 * approved loan of the tool overlaps them, or one is overdue. An overdue loan
 * has no end until the lender marks it returned, as for the public list
 * (RULE-005), so it clashes with any dates from today on.
 */
export async function clashWithApprovedLoans(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  dates: { startDate: string; endDate: string },
): Promise<"overdue" | "overlap" | null> {
  if (await hasOverdueLoan(ctx, toolId, todayUtc())) {
    return "overdue";
  }
  const loans = await approvedLoans(ctx, toolId);
  return loans.some((loan) => rangesOverlap(loan, dates)) ? "overlap" : null;
}

export const NOT_RETURNED = "This tool hasn't been returned from its last loan yet.";

export async function hasOverdueLoan(ctx: QueryCtx, toolId: Id<"tools">, today: string) {
  return (await approvedLoans(ctx, toolId)).some((loan) => isOverdue(loan, today));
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

/** Who a notification of this type goes to: the loan's lender or its borrower. */
export function recipientId(loan: Doc<"loans">, type: NotificationType): Id<"users"> {
  return RECIPIENT[type] === "lender" ? loan.lenderId : loan.borrowerId;
}

/**
 * Records a notification in the outbox, in the caller's transaction, so it
 * exists only if the change is saved, and schedules its delivery to n8n
 * (decision 0005). Call it after the status change, so the payload carries
 * the new status. The payload holds only what the recipient needs (RULE-015).
 */
export async function notify(ctx: MutationCtx, loanId: Id<"loans">, type: NotificationType) {
  const loan = await getLoan(ctx, loanId);
  const tool = await ctx.db.get("tools", loan.toolId);
  const recipient = await ctx.db.get("users", recipientId(loan, type));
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
  await scheduleDelivery(ctx, outboxId, 0);
}

/**
 * What a request list shows: the tool's name, category and photo, the dates,
 * the status, whether it is overdue, and the recent automation activity. Each list adds the first name of the other
 * party, never an email.
 */
export async function describeLoan(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const tool = await ctx.db.get("tools", loan.toolId);
  return {
    _id: loan._id,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Unknown tool",
    toolCategory: tool?.category ?? "Other",
    toolPhotoUrl: await photoUrl(ctx, tool),
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: isOverdue(loan, today),
    activity: await recentActivity(ctx, loan._id),
  };
}

const EMAIL_NAMES: Record<NotificationType, string> = {
  request_created: "Request email",
  request_approved: "Approval email",
  request_declined: "Decline email",
  request_declined_overlap: "Decline email",
  request_cancelled_by_borrower: "Cancellation email",
  request_cancelled_listing_removed: "Cancellation email",
  loan_returned: "Return email",
};

/** "Approval email to the borrower": names the role, not the person. */
export function emailName(type: NotificationType) {
  return `${EMAIL_NAMES[type]} to the ${RECIPIENT[type]}`;
}

/**
 * The three latest things n8n reported doing for a loan, newest first, such
 * as "Overdue reminder sent" with its time. Labels name roles, not people.
 */
export async function recentActivity(ctx: QueryCtx, loanId: Id<"loans">) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(3);
  return await Promise.all(
    events.map(async (event) => {
      let label = "Overdue reminder sent";
      if (event.kind === "notification") {
        const outboxId = ctx.db.normalizeId("outbox", event.key);
        const row = outboxId && (await ctx.db.get("outbox", outboxId));
        label = row ? `${EMAIL_NAMES[row.type]} sent to the ${RECIPIENT[row.type]}` : "Email sent";
      }
      return { label, at: event._creationTime };
    }),
  );
}

export async function firstNameOf(ctx: QueryCtx, userId: Id<"users">) {
  return (await ctx.db.get("users", userId))?.firstName ?? null;
}
