import { v } from "convex/values";

// Listing fields (RULE-006). The UI imports these lists so its forms offer the
// same choices that Convex accepts.
export const CATEGORIES = [
  "Power tools",
  "Hand tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Cleaning",
  "Other",
] as const;
export const CONDITIONS = ["New", "Good", "Fair", "Worn"] as const;
export const NAME_MAX_LENGTH = 80;
export const DESCRIPTION_MAX_LENGTH = 280;

export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];

export const categoryValidator = v.union(...CATEGORIES.map((c) => v.literal(c)));
export const conditionValidator = v.union(...CONDITIONS.map((c) => v.literal(c)));

// Request statuses (RULE-008). An approved request is also called a loan.
export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

// One notification per event, each to the party who did not cause it (RULE-014).
export const notificationTypeValidator = v.union(
  v.literal("request_created"),
  v.literal("request_approved"),
  v.literal("request_declined"),
  v.literal("request_declined_overlap"),
  v.literal("request_cancelled_by_borrower"),
  v.literal("request_cancelled_listing_removed"),
  v.literal("loan_returned"),
);
