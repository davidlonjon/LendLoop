import { paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import { roleValidator } from "../schema";
import {
  auditActionValidator,
  categoryValidator,
  conditionValidator,
  loanStatusValidator,
} from "./model";

// What each public function returns, field by field. Convex checks every
// result against its validator and refuses one with any other field, so a
// field added by mistake fails instead of reaching the browser (RULE-005,
// RULE-015, and the views listed in docs/architecture.md).

const nullableString = v.union(v.string(), v.null());

/** RULE-005: a tool's name, category and photo, nothing else, not even its ID. */
const publicTool = v.object({
  name: v.string(),
  category: categoryValidator,
  photoUrl: v.union(v.string(), v.null()),
});

const availability = {
  availableToday: v.boolean(),
  overdue: v.boolean(),
  booked: v.array(v.object({ startDate: v.string(), endDate: v.string() })),
};

const listing = {
  _id: v.id("tools"),
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
  photoUrl: nullableString,
};

const tool = v.object({
  ...listing,
  isMine: v.boolean(),
  ownerFirstName: nullableString,
  ownerTrustedLender: v.boolean(),
  ...availability,
});

const myTool = v.object({ ...listing, ...availability });

const request = {
  _id: v.id("loans"),
  toolId: v.id("tools"),
  toolName: v.string(),
  toolCategory: categoryValidator,
  toolPhotoUrl: nullableString,
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatusValidator,
  overdue: v.boolean(),
  activity: v.array(v.object({ label: v.string(), at: v.number() })),
};

const myRequest = v.object({ ...request, lenderFirstName: nullableString });

const incomingRequest = v.object({
  ...request,
  borrowerFirstName: nullableString,
  toolOverdue: v.boolean(),
});

const adminLoan = v.object({
  ...request,
  lenderFirstName: nullableString,
  borrowerFirstName: nullableString,
});

const lender = v.object({
  _id: v.id("users"),
  firstName: nullableString,
  email: v.string(),
  trustedLender: v.boolean(),
  activeListings: v.number(),
});

const auditEntry = v.object({
  _id: v.id("auditLog"),
  at: v.number(),
  action: auditActionValidator,
  byOperator: v.boolean(),
  actorFirstName: nullableString,
  targetFirstName: nullableString,
  toolName: nullableString,
});

const failedAutomation = v.object({
  _id: v.string(),
  source: v.union(v.literal("delivery"), v.literal("n8n")),
  state: v.union(v.literal("failed"), v.literal("retrying")),
  at: v.number(),
  summary: v.string(),
  dates: v.union(v.object({ startDate: v.string(), endDate: v.string() }), v.null()),
  error: nullableString,
  attempts: nullableString,
  nextAttemptAt: v.union(v.number(), v.null()),
});

export const views = {
  adminSummary: v.object({
    overdueLoans: v.number(),
    failedAutomations: v.number(),
    retryingDeliveries: v.number(),
  }),
  navCounts: v.object({ incomingPending: v.number(), myOverdue: v.number() }),
  currentUser: v.union(
    v.null(),
    v.object({
      email: v.string(),
      firstName: nullableString,
      role: roleValidator,
      trustedLender: v.boolean(),
    }),
  ),
  publicTools: paginationResultValidator(publicTool),
  tool,
  tools: paginationResultValidator(tool),
  myTools: paginationResultValidator(myTool),
  myRequests: paginationResultValidator(myRequest),
  incomingRequests: paginationResultValidator(incomingRequest),
  adminLoans: paginationResultValidator(adminLoan),
  lenders: paginationResultValidator(lender),
  auditLog: paginationResultValidator(auditEntry),
  failedAutomations: v.array(failedAutomation),
};
