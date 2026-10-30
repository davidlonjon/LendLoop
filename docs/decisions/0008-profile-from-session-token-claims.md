# Decision 0008: Email and first name come from the session token

Status: accepted (owner, 2026-10-30)
Date: 2026-10-30

## Context and evidence

Notifications need each user's email and first name ([RULE-015](../rules.md#rule-015)), so Convex must store them. On 2026-10-30, a decoded Clerk session token from the owner's app carried only `aud`, `iss`, `sub` and Clerk's own session claims: no email, no name. Clerk's webhooks cannot reach a local Convex ([decision 0001](0001-run-everything-locally.md)), and the caller's identity must never come from an argument ([RULE-001](../rules.md#rule-001)). The plan in [current state](../current-state.md) said to add the email to the token if it was missing.

## Alternatives

- **Custom session token claims:** Clerk adds `email` and `given_name` to every session token, and Convex reads them from `ctx.auth`. One manual step in the Clerk dashboard, which Clerk's API cannot do.
- **Convex calls Clerk's Backend API:** an action fetches the profile with the Clerk secret key. Convex would then hold that secret, and first visits would depend on a network call.
- **The browser sends them:** rejected, because the values would not be verified.

## Decision

Custom session token claims. Clerk signs them, so Convex trusts them as much as the user ID. `users.ensureCurrent` copies them into the `users` table on each visit, and refuses a token without an email with a message that points to the README.

## Consequences

- Reviewers add the claims when they create their Clerk app (README, Setup step 1).
- A changed email or first name reaches Convex on the user's next visit. Clerk refreshes the token every minute.
- The claims add a few dozen bytes to the session cookie, well within Clerk's limit of 1.2 KB for custom claims.
- A user may have no first name in Clerk, so `firstName` is optional. The home page then greets them by email, and notifications will need a fallback too.

## Supersession

None.
