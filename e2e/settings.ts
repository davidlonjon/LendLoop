// What the end-to-end tests need, and why they skip without it.

export const hasClerkKeys = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
export const NO_CLERK_KEYS =
  "Skipped: the end-to-end tests need NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY, in .env.local as for the app.";

/** Two users of the Clerk instance, signed in by email through Clerk's testing helpers. */
export const lenderEmail = process.env.E2E_LENDER_EMAIL ?? "";
export const borrowerEmail = process.env.E2E_BORROWER_EMAIL ?? "";
export const NO_TEST_USERS =
  "Skipped: set E2E_LENDER_EMAIL and E2E_BORROWER_EMAIL to two users of your Clerk instance, such as lender+clerk_test@example.com.";
