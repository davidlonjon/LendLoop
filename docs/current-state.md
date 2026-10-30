# Current state

Updated: 2026-10-30. Phase: building. Steps 1 to 4 of the plan are done.

## Delivered

- The brief, archived word for word with its checksum ([sources](sources/README.md)).
- The requirements checklist and scope ([SPEC](../SPEC.md)).
- 18 rules, each with an example ([index](behaviors.md)).
- The design ([architecture](architecture.md)) and eight decision records ([decisions](decisions/README.md)), with [decision 0003](decisions/0003-roles-live-in-convex.md) accepted after step 2.
- The documentation checker, ported from Python to TypeScript, with tests.
- Step 1: a Next.js app with Clerk sign-in and a local Convex deployment. Each user's Convex record is created on their first signed-in visit from the Clerk session token, and an operator grants or removes admin from the command line. The home page shows the name, the tagline and the sign-in button.
- Step 2: listings, requests and loans as Convex functions, and the admin's three powers ([architecture](architecture.md#convex-functions-as-built)). Every request change records its notification in the outbox, in the same transaction.
- Step 3: the pages ([architecture](architecture.md#pages-as-built)). The public page lists the tools available today; signed-in users get All tools, My listings, My requests and Incoming requests, and admins an Admin page.
- Step 4: Convex's side of the n8n integration ([architecture](architecture.md#http-endpoints-for-n8n-as-built)). Requests are signed both ways, the outbox is delivered to n8n's webhook with retries and marked failed after the last attempt, and n8n has two signed endpoints: the overdue list and write-backs with idempotency keys.
- Tests for every rule, linked from the [index](behaviors.md). For [RULE-014](rules.md#rule-014) and [RULE-016](rules.md#rule-016) to [RULE-018](rules.md#rule-018), they cover Convex's side; n8n's side arrives in step 5.
- Three rules were settled by the owner during step 2 and recorded in [decision 0007](decisions/0007-rules-for-gaps-in-the-brief.md): an overdue tool stays lent out until returned ([RULE-005](rules.md#rule-005)), approval is refused once the start date has passed ([RULE-010](rules.md#rule-010)), and a loan can't be marked returned before it starts ([RULE-012](rules.md#rule-012)).

## Active objective and scope

Build LendLoop as described in SPEC. Next is step 5 of the plan below.

## Blockers and unknowns

**Settled in step 1**

1. Networking. The local Convex backend serves its client API on port 3210 and HTTP actions on port 3211, listening on all interfaces. A Convex action reached a container published on `localhost:5678` (HTTP 200). A container reached Convex on both ports through `host.docker.internal`, given `extra_hosts: ["host.docker.internal:host-gateway"]`, which Linux needs and Docker Desktop provides by default. From inside Convex, `host.docker.internal` does not resolve, so Convex must call n8n at `localhost:5678`.
2. The Clerk token. With Clerk's Convex integration on, the session token carries `aud: "convex"`, `iss` and `sub`, and no email or name. The owner added `email` and `given_name` to the session token claims on 2026-10-30 ([decision 0008](decisions/0008-profile-from-session-token-claims.md)). Convex now receives both, and rejects tokens with a bad signature.

**To verify early**

3. n8n 2's Crypto node can take its HMAC secret from a credential, and the Webhook node's Raw Body option gives the exact bytes received. Convex's signatures are standard HMAC-SHA256 in lowercase hex: signatures made with `openssl` were accepted on 2026-10-30.
4. Importing workflows from the command line keeps their IDs, so the link to the error workflow survives.
5. The error workflow runs only for automatic runs, not manual ones. Confirm this, and document how a reviewer can see it work.

**Known quirks**

- `next dev` (Next.js 16.4) appends its own block to `AGENTS.md`. `agentRules: false` in `next.config.ts` turns that off.
- Clerk asks for an email code when someone signs in from a new device. Test addresses containing `+clerk_test` accept the code `424242`. The owner's Clerk app has four such test users, created on 2026-10-30: `alice`, `bob`, `carol` and `dana`, each `+clerk_test@example.com`. Their password is not stored anywhere in the repository.
- In automated browser runs, a sign-in sometimes takes more than 20 seconds, with ClerkJS logging "needs_client_trust not supported yet" during the new-device step. The session still completes. Seen once in five sign-ins on 2026-10-30.
- The local Convex backend listens on all interfaces, so on a shared network other machines can reach its public functions. Fine for local development; the production note should cover it.

## Next concrete action

The build plan, in order:

1. ~~Set up Next.js, the local Convex deployment and Clerk. Sign-in works, users are created on their first visit, and the first admin is granted from the command line. Settle items 1 and 2 above.~~ Done 2026-10-30.
2. ~~Listings and requests, with every rule enforced in Convex, and tests linked from the [index](behaviors.md). Includes the admin's Trusted Lender mark.~~ Done 2026-10-30.
3. ~~Pages: public, all tools, my listings, my requests, incoming requests, admin.~~ Done 2026-10-30.
4. ~~Signing helpers, the outbox and the HTTP endpoints, with tests.~~ Done 2026-10-30.
5. docker-compose with n8n and Mailpit, and the three workflows. Settle items 3 to 5, then export the workflows and check the JSON.
6. Bonus: automation activity on each loan, and the admin view of failed automations.
7. Seed script (including an overdue loan), README, production note, "How I used AI".
8. Check every flow end to end in a browser, and record the evidence here.

## Verification evidence

Step 4, on 2026-10-30:

- `npm test` passes 69 of 69 tests. Six faults were planted one at a time (no timestamp check, write-backs not idempotent, the overdue list ignoring today's reminders, no retries, an extra field in the webhook payload, only missing signatures rejected); each made a test fail.
- `npm run typecheck` and `npm run lint` pass.
- Against the local deployment, with the three settings set and a stand-in for n8n's webhook in `node` that checks signatures the way n8n will: with nothing on port 5678, Bob's request got one failed attempt ("Connection refused") and a retry scheduled 10 seconds later. The stand-in, started before then, received the retry with a valid signature and only the RULE-015 fields, and the row became `delivered` after 2 attempts.
- With `curl` and `openssl` signatures: the overdue list answered 401 without a signature, with a wrong secret and with a 10-minute-old timestamp, and 200 when signed. A notification write-back answered `recorded`, then `duplicate`; a failure write-back was recorded; a malformed one got 400. Each rejection's reason appeared in the Convex logs.
- The webhook stand-in is not n8n: n8n's own checks arrive in step 5.

Step 3, on 2026-10-30, in Chromium (Playwright) against `npm run dev` and the local Convex deployment, signed in as Alice, Bob, Carol and Dana (admin):

- Signed out: the home page shows the tagline and the available tools; opening `/tools` redirects to Clerk's sign-in page.
- Alice listed a drill and edited its condition. Carol listed a tent. Bob filtered All tools by category, then requested the drill from today, the tent and a hedge trimmer.
- Carol's request overlapping Bob's pending one went through; her request overlapping an approved loan showed Convex's refusal message on the card.
- Alice approved Bob's drill request: Carol's overlapping request moved to Past as Declined, and the drill left the public list. Alice marked it returned, and it came back. The hedge trimmer loan, which starts later, offered no Mark returned button.
- Bob cancelled a pending request. Alice declined a request for a rake, and Bob saw it declined. Alice removed the rake from My listings, after the confirmation.
- Dana marked Alice as Trusted Lender (the badge appeared on Alice's tools), saw both loans in All loans with first names only, and removed Carol's tent from All tools; Bob's tent request became Cancelled. Bob has no Admin link, and `/admin` tells him it is for admins.
- At 390 px wide, All tools has no sideways scrolling.
- 45 of 46 checks passed. The failure was a sign-in that exceeded the script's 20-second wait (see Known quirks); the flows after it ran signed in and passed.
- `npm test` (53 tests), `npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-docs.ts` pass.
- Not exercised: the error page shown when a query fails.

Step 2, on 2026-10-30:

- `npm test` passes 53 of 53 tests. Five faults were planted one at a time (overdue tools shown as free, approval after the start date, removal cancelling the loan in progress, return before the start date, approval leaving overlapping requests pending); each made the test for its rule fail.
- `npm run typecheck` and `npm run lint` pass, and `npx convex dev` deployed the functions and indexes to the local deployment.
- Against that deployment, with real Clerk session tokens: Alice listed a tool; the signed-out public list returned only its name and category; Dana requested it and could not approve her own request; Alice approved it; Dana's admin view listed the loan with first names only; the outbox held one notification for Alice and one for Dana.
- No page shows listings or requests yet, so nothing from step 2 was checked in a browser.

Step 1, on 2026-10-30, in a cloud container with Node 22.22:

- `npm test` passes 15 of 15 tests. The access test was checked against a planted query with no session check and a `role` argument: both of its checks failed, as intended.
- `npm run typecheck`, `npm run lint` and `npm run build` pass.
- Against the running local deployment, with real Clerk session tokens: no token is refused with "Sign in to continue."; a tampered token is refused by Convex; `users:setRole` called through the client API gets "Could not find public function".
- In Chromium (Playwright), against `npm run dev`: signed out, the home page shows the name, the tagline and "Sign in to lend or borrow". Before the claims were added, signing in showed the missing-email message. After, Alice and Dana signed in through the Clerk modal, their records appeared in the `users` table with role `user`, and the page greeted them by first name. `npx convex run users:setRole` refused an email that had never signed in, then made Dana an admin, and her page showed the Admin badge.
- `node scripts/check-docs.ts` and `node --test scripts/check-docs.test.ts` pass.

The n8n workflows are not built yet, so the tests for [RULE-014](rules.md#rule-014) and [RULE-016](rules.md#rule-016) to [RULE-018](rules.md#rule-018) cover Convex's side only.
