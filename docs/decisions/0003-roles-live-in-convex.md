# Decision 0003: Roles and Trusted Lender live in Convex

Status: proposed (2026-10-30), to accept once built
Date: 2026-10-30

## Context and evidence

The brief requires two roles enforced "with best practices, enforced in Convex functions". [RULE-002](../rules.md#rule-002) says only an operator grants admin. The Trusted Lender mark is set by admins in the app.

## Alternatives

- **Clerk `unsafeMetadata`:** rejected, because users can edit it themselves.
- **Clerk `publicMetadata`, copied into the session token:** only the backend can write it, which is Clerk's usual approach. Convex would read the role from the token, but a change waits until the token refreshes, and it depends on configuring the token.
- **A `role` field on the Convex `users` table:** checked where the data lives, effective immediately, and readable in the same transaction as the rest of the rule.

## Decision

Proposed: store the role and the Trusted Lender flag in the Convex `users` table. Create a user's record on their first signed-in visit, from their Clerk identity. Grant the first admin with an internal function run from the command line (`npx convex run`), which the browser cannot call.

## Consequences

- Every check reads the role from Convex. Every public function starts with the shared helper `requireUser` or `requireAdmin` (`convex/lib/auth.ts`), and a test calls each public function without a session to catch one that forgets.
- Removing someone's admin role takes effect on their next call.
- The README documents the command that grants the first admin.

Built on 2026-10-30 (step 1 of the plan): the `users` table, first-visit creation and the command. The Trusted Lender mark is stored but cannot be set yet, so the record stays proposed until step 2.
