import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  auditActionValidator,
  categoryValidator,
  conditionValidator,
  loanStatusValidator,
  notificationTypeValidator,
} from "./lib/model";

export const roleValidator = v.union(v.literal("user"), v.literal("admin"));

export default defineSchema({
  // One record per Clerk account, created on the account's first signed-in
  // visit (decision 0003). The role and the Trusted Lender mark live here, not
  // in Clerk, so every check reads them in the same transaction as its data.
  users: defineTable({
    clerkUserId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    role: roleValidator,
    trustedLender: v.boolean(),
  })
    .index("by_clerk_user_id", ["clerkUserId"])
    .index("by_email", ["email"]),

  // A removed listing keeps its row, with removedAt set (RULE-007).
  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    // The listing's photo in Convex's storage, if it has one (RULE-006).
    photoId: v.optional(v.id("_storage")),
    removedAt: v.optional(v.number()),
  })
    .index("by_owner_and_removed", ["ownerId", "removedAt"])
    .index("by_removed_and_category", ["removedAt", "category"])
    // Search on All tools: words of the name, the last one possibly unfinished.
    .searchIndex("search_name", { searchField: "name", filterFields: ["removedAt", "category"] }),

  // Photos uploaded and not yet saved with a listing (RULE-006): whose they
  // are, so that only the uploader can save one, and when they came, so that
  // a daily job deletes those left over.
  uploads: defineTable({
    ownerId: v.id("users"),
    storageId: v.id("_storage"),
  })
    .index("by_owner", ["ownerId"])
    .index("by_storage", ["storageId"]),

  // A borrow request, and the loan it becomes once approved. Dates are
  // calendar days, YYYY-MM-DD, both included.
  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatusValidator,
    statusChangedAt: v.number(),
  })
    .index("by_tool_and_status", ["toolId", "status"])
    // A borrower's requests, by status: My requests, and the count of
    // pending ones (RULE-020).
    .index("by_borrower_and_status", ["borrowerId", "status"])
    // A lender's requests, by status: Incoming requests.
    .index("by_lender_and_status", ["lenderId", "status"])
    // The admin's loan lists, newest first, which the index below can't give.
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes -- sorted by _creationTime, not endDate.
    .index("by_status", ["status"])
    // Overdue loans (RULE-013), approved with an end date before today: the
    // reminders and the Admin page's count read only these.
    .index("by_status_and_end_date", ["status", "endDate"]),

  // Notifications for n8n, written in the same transaction as the change they
  // report, then delivered with retries (decision 0005). The payload holds
  // only what the recipient needs (RULE-015). The row's ID is the event ID.
  outbox: defineTable({
    loanId: v.id("loans"),
    type: notificationTypeValidator,
    payload: v.object({
      // Both cleared 30 days after the notification, once it is delivered or
      // failed (RULE-021).
      recipientEmail: v.optional(v.string()),
      recipientFirstName: v.optional(v.string()),
      toolName: v.string(),
      startDate: v.string(),
      endDate: v.string(),
      status: loanStatusValidator,
    }),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    attempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    // The scheduled job of the latest attempt, which the sweep checks.
    deliveryJobId: v.optional(v.id("_scheduled_functions")),
    // When the recipient's email and first name were cleared (RULE-021).
    clearedAt: v.optional(v.number()),
  })
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"])
    // Rows not cleared yet, by status, oldest first: the daily clearing reads
    // only these.
    .index("by_cleared_and_status", ["clearedAt", "status"]),

  // What n8n reports back: a notification sent, a reminder sent, or a failed
  // run. The key makes each write-back idempotent (RULE-017, decision 0006).
  automationEvents: defineTable({
    key: v.string(),
    kind: v.union(v.literal("notification"), v.literal("reminder"), v.literal("failure")),
    loanId: v.optional(v.id("loans")),
    // For failures: the workflow, the node and the error message.
    detail: v.optional(v.string()),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"])
    .index("by_kind", ["kind"]),

  // Each use of an admin power on someone else, and each role change
  // (RULE-019). Entries hold IDs, not copies of names or emails, and are only
  // ever added, through lib/audit.ts.
  auditLog: defineTable({
    // The admin who acted. Absent when an operator changed a role from the
    // command line, where there is no session.
    actorId: v.optional(v.id("users")),
    action: auditActionValidator,
    // Whose listing was removed, or whose mark or role changed.
    targetUserId: v.id("users"),
    toolId: v.optional(v.id("tools")),
  }),
});
