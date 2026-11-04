import type { PaginationOptions } from "convex/server";
import { type Infer, v } from "convex/values";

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

// Control characters, such as line breaks, tabs and null, and the characters
// that reverse or isolate the direction of the text after them, which can make
// a name read differently from what it holds, on the page and in emails.
// Listings refuse them (RULE-006); first names from Clerk lose them. Written
// as escapes: the characters themselves would be invisible here too.
export const HIDDEN_CHARACTERS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u;

// The groups My requests and Incoming requests show, each paginated on its
// own: overdue loans (RULE-013), waiting for an answer, approved (current and
// upcoming loans, overdue ones excepted), and past (declined, cancelled or
// returned).
export const requestGroupValidator = v.union(
  v.literal("overdue"),
  v.literal("pending"),
  v.literal("approved"),
  v.literal("past"),
);

// Limits per user, admins included, against abuse (RULE-020).
export const MAX_ACTIVE_LISTINGS = 10;
export const MAX_PENDING_REQUESTS = 10;

// The most items one page of a list holds, whatever size the caller asks for,
// so that one call, signed out included, can't make Convex read without bound.
// The app asks for 20.
export const MAX_PAGE_SIZE = 50;

// Items counted for a badge or the admin summary, at most; the page shows "99+" above.
export const MAX_COUNTED = 100;

/** The caller's pagination options, with the page size capped at MAX_PAGE_SIZE. */
export function boundedPage(options: PaginationOptions): PaginationOptions {
  return { ...options, numItems: Math.max(1, Math.min(options.numItems, MAX_PAGE_SIZE)) };
}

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
export type LoanStatus = Infer<typeof loanStatusValidator>;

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

// What n8n reports back (RULE-017): a notification sent, a reminder sent, or a failed run.
export const AUTOMATION_KINDS = ["notification", "reminder", "failure"] as const;
export const automationKindValidator = v.union(...AUTOMATION_KINDS.map((k) => v.literal(k)));

// What the audit log records (RULE-019): an admin's power used on someone
// else, or an operator's role change.
export const auditActionValidator = v.union(
  v.literal("listing_removed"),
  v.literal("trusted_lender_marked"),
  v.literal("trusted_lender_unmarked"),
  v.literal("made_admin"),
  v.literal("made_user"),
  v.literal("delivery_retried"),
);

// A listing's photo (RULE-006): checked in Convex, and by the form first.
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
