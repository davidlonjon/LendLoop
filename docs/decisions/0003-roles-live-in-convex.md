# Decision 0003: Roles and Trusted Lender live in Convex

Status: accepted (built and checked, 2026-10-30)
Date: 2026-10-30

## Context and evidence

The brief requires two roles enforced "with best practices, enforced in Convex functions". [RULE-002](../rules.md#rule-002) says only an operator grants admin. The Trusted Lender mark is set by admins in the app.

## Alternatives

- **Clerk `unsafeMetadata`:** rejected, because users can edit it themselves.
- **Clerk `publicMetadata`, copied into the session token:** only the backend can write it, which is Clerk's usual approach. Convex would read the role from the token, but a change waits until the token refreshes, and it depends on configuring the token.
- **A `role` field on the Convex `users` table:** checked where the data lives, effective immediately, and readable in the same transaction as the rest of the rule.

## Decision

Chosen: store the role and the Trusted Lender flag in the Convex `users` table. Create a user's record on their first signed-in visit, from their Clerk identity. Grant the first admin with an internal function run from the command line (`npx convex run`), which the browser cannot call.

## Consequences

- Every check reads the role from Convex. Every public function starts with a shared helper from `convex/lib/auth.ts`: `requireUser` or `requireAdmin`, or `requireIdentity` in the three that can't read a user record (`users.ensureCurrent` and `users.current`, which run before it exists, and `photos.upload`, an action). The public list, `tools.listPublic`, is the one function open to visitors. A test calls each public function without a session to catch one that forgets.
- Removing someone's admin role takes effect on their next call.
- The README documents the command that grants the first admin.

Built on 2026-10-30: the `users` table, first-visit creation and the command in step 1, and the admin functions for the Trusted Lender mark (`admin.setTrustedLender`) in step 2. Tests for [RULE-002](../rules.md#rule-002) and [RULE-003](../rules.md#rule-003) pass.
