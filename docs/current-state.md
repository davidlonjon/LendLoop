# Current state

Updated: 2026-10-31. Phase: built. All 8 steps of the plan are done. LendLoop runs on the owner's Mac up to Setup step 5. Left for the owner: the items under "For the owner to review", including their own paragraph in the README's "How I used AI" and a judgment on the layout.

## Delivered

- The brief, archived word for word with its checksum ([sources](sources/README.md)).
- The requirements checklist and scope ([SPEC](../SPEC.md)).
- 18 rules, each with an example ([index](behaviors.md)).
- The design ([architecture](architecture.md)) and eight decision records ([decisions](decisions/README.md)), with decisions [0003](decisions/0003-roles-live-in-convex.md) to [0006](decisions/0006-idempotency-keys.md) accepted once built.
- The documentation checker, ported from Python to TypeScript, with tests.
- Step 1: a Next.js app with Clerk sign-in and a local Convex deployment. Each user's Convex record is created on their first signed-in visit from the Clerk session token, and an operator grants or removes admin from the command line. The home page shows the name, the tagline and the sign-in button.
- Step 2: listings, requests and loans as Convex functions, and the admin's three powers ([architecture](architecture.md#convex-functions-as-built)). Every request change records its notification in the outbox, in the same transaction.
- Step 3: the pages ([architecture](architecture.md#pages-as-built)). The public page lists the tools available today; signed-in users get All tools, My listings, My requests and Incoming requests, and admins an Admin page.
- Step 4: Convex's side of the n8n integration ([architecture](architecture.md#http-endpoints-for-n8n-as-built)). Requests are signed both ways, the outbox is delivered to n8n's webhook with retries and marked failed after the last attempt, and n8n has two signed endpoints: the overdue list and write-backs with idempotency keys.
- Step 5: docker-compose with n8n 2.45.7 and Mailpit, and the three workflows ([architecture](architecture.md#n8n-workflows-as-built)), imported and published at every start, with `scripts/check-workflows.ts` to check their JSON.
- Step 6: each loan shows its recent automation activity ("Overdue reminder sent 2 days ago"), and the admin page lists failed automations: deliveries that failed or are being retried, and failed n8n runs.
- Step 7: the README for reviewers (setup, environment variables, architecture, n8n, security and data-minimization decisions, the production note, and a draft "How I used AI"), and the seed script (`npx convex run seed:run`), needed to test the reminders: four demo neighbors, eight tools and requests in every status, including an overdue loan.
- Tests for every rule, linked from the [index](behaviors.md). For [RULE-014](rules.md#rule-014) and [RULE-016](rules.md#rule-016) to [RULE-018](rules.md#rule-018), they cover Convex's side, and n8n's side was checked live.
- Three rules were settled by the owner during step 2 and recorded in [decision 0007](decisions/0007-rules-for-gaps-in-the-brief.md): an overdue tool stays lent out until returned ([RULE-005](rules.md#rule-005)), approval is refused once the start date has passed ([RULE-010](rules.md#rule-010)), and a loan can't be marked returned before it starts ([RULE-012](rules.md#rule-012)).

## Active objective and scope

LendLoop is built as described in SPEC. While the owner was away, the work went on without their input; the choices made meanwhile are listed under "For the owner to review". Whether to add a hosted demo is still open ([decision 0001](decisions/0001-run-everything-locally.md)).

## Blockers and unknowns

**Settled in step 1**

1. Networking. The local Convex backend serves its client API on port 3210 and HTTP actions on port 3211, listening on all interfaces. A Convex action reached a container published on `localhost:5678` (HTTP 200). A container reached Convex on both ports through `host.docker.internal`, given `extra_hosts: ["host.docker.internal:host-gateway"]`, which Linux needs and Docker Desktop provides by default. From inside Convex, `host.docker.internal` does not resolve, so Convex must call n8n at `localhost:5678`.
2. The Clerk token. With Clerk's Convex integration on, the session token carries `aud: "convex"`, `iss` and `sub`, and no email or name. The owner added `email` and `given_name` to the session token claims on 2026-10-30 ([decision 0008](decisions/0008-profile-from-session-token-claims.md)). Convex now receives both, and rejects tokens with a bad signature.

**Settled in step 5**

3. The Crypto node (version 2) reads its HMAC secret from a `crypto` credential (from its source in the 2.45.7 image, and live). With Raw Body on, the Webhook node gives the exact bytes received, as base64 binary; Extract From File turns them into text for the HMAC. A pretty-printed body with accented letters, signed with `openssl`, was accepted.
4. `n8n import:workflow` keeps the IDs in the JSON: `publish:workflow --id=llRequestNotify1` found it, and the error workflow ran from the link in the other workflows' settings. Two catches: import can't replace a published workflow, so `n8n/start.sh` unpublishes everything first, and n8n 2.45 runs an error workflow only if it is published.
5. n8n calls the error workflow only when `mode !== 'manual'` (from `execution-lifecycle-hooks.js` in the image). Live, it ran for webhook runs that failed. A run started by hand in the editor was not tried. The README tells reviewers to stop Mailpit and request a tool to see it work.

**Known quirks**

- `next dev` (Next.js 16.4) appends its own block to `AGENTS.md`. `agentRules: false` in `next.config.ts` turns that off.
- Clerk asks for an email code when someone signs in from a new device. Test addresses containing `+clerk_test` accept the code `424242`. The owner's Clerk app has four such test users, created on 2026-10-30: `alice`, `bob`, `carol` and `dana`, each `+clerk_test@example.com`. Their password is not stored anywhere in the repository.
- In automated browser runs, a sign-in sometimes takes more than 20 seconds, with ClerkJS logging "needs_client_trust not supported yet" during the new-device step. The session still completes. Seen once in five sign-ins on 2026-10-30.
- The local Convex backend listens on all interfaces, so on a shared network other machines can reach its public functions. Fine for local development; the production note should cover it.
- Docker Hub refused anonymous pulls of the n8n image from this cloud container (HTTP 429; `docker.n8n.io` redirects to Docker Hub). The identical image (digest `sha256:9a8d8dcea756…`) came from `mirror.gcr.io` and was tagged locally. Reviewers on their own machines are unlikely to meet the limit; on the owner's Mac, on 2026-10-31, the pull from `docker.n8n.io` worked.
- n8n listens on `::` by default, which fails where Docker has no IPv6; `N8N_LISTEN_ADDRESS=0.0.0.0` in docker-compose fixes it.
- `n8n execute --id=...` only runs workflows that start with an Execute Workflow Trigger, so it can't stand in for the schedule. The scheduled path was tested by giving the reminder workflow an every-minute schedule temporarily.
- From this container, n8n logs certificate errors when it calls api.n8n.io, because outbound HTTPS goes through an inspecting proxy. Unrelated to LendLoop.
- `next dev` reads `.env` as well as `.env.local` (it logs "Environments: .env.local, .env"), so the Next.js server process receives the two n8n signing secrets, which it doesn't use. They don't reach the browser, having no `NEXT_PUBLIC_` prefix. A proposal, not done: give Docker Compose a file of its own (`docker compose --env-file`), which changes Setup step 4.
- On Node 26, every `npx convex` command prints an `ExperimentalWarning` about `localStorage` on stderr. Harmless: `$(npx convex env get …)` in Setup step 4 captures only the value.
- `@clerk/nextjs` 7.9 logs that `createRouteMatcher` is deprecated on the first request. It still works.

**For the owner to review**

Choices made while the owner was away, each reversible:

- The seed script was written during step 5, because testing the reminders needed an overdue loan. It takes an optional `you` email that makes the reviewer a borrower, a lender and an overdue borrower in the demo.
- n8n's webhook answers Convex as soon as the request is verified, before sending the email. Step 8 found that when the mail server was down, n8n kept Convex waiting past its timeout, Convex resent the event, and the email went out twice once the server returned. A 30-second timeout tried during step 5 only made that rarer, so it went back to 10 seconds. Trade-off: an email that fails after n8n's retries is reported (admin page and admin email) but not resent; Convex's retries now cover n8n being unreachable. Recorded in [decision 0005](decisions/0005-outbox-with-retries.md).
- The failure key is `failure:<workflow ID>:<execution ID>:<day>`, so it stays unique if n8n's volume is reset and execution IDs restart.
- The admin address for failure emails is `admin@lendloop.local`, written in the error workflow. Mailpit catches it like every other email.
- The Convex address n8n calls, `http://host.docker.internal:3211`, is written in the workflows, since n8n blocks environment variables in expressions. Production would change it there.
- The README's "How I used AI" is written in the owner's voice from what is known in the repository and this session. It ends with a visible placeholder, "[Owner: add what you reviewed and changed yourself.]", for the part only the owner can write; the SPEC item stays unchecked until then.
- The README's production note lists changes the owner may want to reorder or trim.
- SPEC's "Nice, minimal layout" is left unchecked for the owner to judge; screenshots of every page were taken in steps 3 and 8.
- Delivery summaries on the admin page show dates as `2026-11-10`, while the rest of the app shows `Nov 10`. Cosmetic, left as is.

## Next concrete action

Finish the owner's local setup: Setup steps 1 to 5 are done on their Mac (evidence below). Notes for whoever continues:

- Where it was left: everything is stopped. Start n8n and Mailpit with `docker compose up -d` (their containers and n8n's volume are kept), then `npx convex dev` and `npm run dev`, each in its own terminal. The local deployment, `anonymous-LendLoop` in `.convex/local`, keeps its data and all four settings, so `npx convex dev` starts without asking anything. `.env.local` and `.env` are in place.
- Sign in at <http://localhost:3000>. The first sign-in confirms that the Clerk app sends `email` and `given_name`: without them the page shows the missing-email message. Clerk test addresses such as `you+clerk_test@example.com` accept the code `424242`, which makes it quick to sign up several users.
- Then grant admin and add demo data with Setup steps 6 and 7.
- To check it works: a request should put an email in Mailpit at <http://localhost:8025> within seconds. The README's "Seeing it work" shows how to see reminders and failures.
- Known quirks are listed above. On a machine with IPv6 and Docker Desktop, none of the container-specific ones should apply.

The build plan, completed:

1. ~~Set up Next.js, the local Convex deployment and Clerk. Sign-in works, users are created on their first visit, and the first admin is granted from the command line. Settle items 1 and 2 above.~~ Done 2026-10-30.
2. ~~Listings and requests, with every rule enforced in Convex, and tests linked from the [index](behaviors.md). Includes the admin's Trusted Lender mark.~~ Done 2026-10-30.
3. ~~Pages: public, all tools, my listings, my requests, incoming requests, admin.~~ Done 2026-10-30.
4. ~~Signing helpers, the outbox and the HTTP endpoints, with tests.~~ Done 2026-10-30.
5. ~~docker-compose with n8n and Mailpit, and the three workflows. Settle items 3 to 5, then export the workflows and check the JSON.~~ Done 2026-10-30.
6. ~~Bonus: automation activity on each loan, and the admin view of failed automations.~~ Done 2026-10-30.
7. ~~Seed script (including an overdue loan), README, production note, "How I used AI".~~ Done 2026-10-30, except the owner's own paragraph in "How I used AI".
8. ~~Check every flow end to end in a browser, and record the evidence here.~~ Done 2026-10-30.

## Verification evidence

Setup on the owner's Mac, on 2026-10-31 (macOS, Node 26.11.1, Docker 29.8.2 with Compose 5.5.0), continued from where the owner had stopped:

- Already done by the owner: `npm install`, `.env.local` with both Clerk keys, a first `npx convex dev` (which created the local deployment) and `CLERK_FRONTEND_API_URL`. The URL set in Convex matches the host encoded in the publishable key.
- Step 3: `npx convex dev` pushed the functions on the first try, and the three `env set` commands worked as written.
- Step 4: the README's command wrote both secrets into `.env`, 64 hexadecimal characters each. `docker compose up -d` pulled n8n 2.45.7 and Mailpit 1.32.0. n8n imported 3 credentials and 3 workflows and published all three; an unsigned request to its webhook got 401. Mailpit answered on port 8025.
- Step 5: `npm run dev` started Next.js 16.4.3. The home page answered 200 with the tagline and "Sign in to lend or borrow", and Convex logged no errors.
- `npm test` (74 tests), `npm run typecheck` and `npm run lint` pass on Node 26.
- Nothing in the README failed as written. `npm install` had rewritten `package-lock.json`, which still carried the scaffold's name, `lendloop-scaffold`, and no `engines`; the updated lockfile is now committed.
- Not covered: signing in and Setup steps 6 and 7, creating the Clerk app, and Convex's "start without an account" prompt (the owner had answered it before).

Step 8, on 2026-10-30, in Chromium (Playwright) against `npm run dev`, the local Convex deployment, and n8n and Mailpit in docker-compose, signed in as Alice, Bob, Carol and Dana (admin), after the seed:

- Signed out: the home page lists the seeded tools available today, and hides the overdue ladder and the camping stove lent out now.
- Alice listed a tool; Bob requested it, and n8n emailed Alice ("A neighbor asked to borrow…", no borrower named). Alice approved, n8n emailed Bob, and the loan showed its activity lines. Bob cancelled the approved loan before its start, and n8n emailed Alice.
- Carol requested a tool for today; Alice approved and marked it returned, and n8n emailed Carol.
- Bob's seeded overdue wheelbarrow showed Overdue and "Overdue reminder sent … ago" from that morning's reminder run.
- Inbox down: Carol's request was delivered to n8n on the first attempt; the email failed and the admin page showed the failed n8n run; no copy was sent after the inbox returned.
- n8n down: Bob's request showed on the admin page as "Retrying" with "Connection refused"; after n8n restarted, a retry delivered it, the entry left the list, and Chloé received exactly one email.
- 31 of 31 checks passed, with no console errors from the app. An earlier run of the same flows, before the webhook change, found the duplicate email described under "For the owner to review".
- After the change: `npm test` (74 tests), `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-docs.ts` and `node scripts/check-workflows.ts` pass.

Fresh setup from the README, on 2026-10-30: a new clone of this branch, `npm install`, `.env.local` from `.env.example`, a new local Convex deployment, the README's `env set` commands, `.env` written with its command, `docker compose up -d` on a new n8n volume, and `npm run dev` with the Clerk keys only in `.env.local`. The first push failed until the issuer was set, as the README says. Then, in the browser: the public page loaded empty; first visits created Alice's and Dana's records; the README's commands made Dana an admin and added the demo data with Alice in it; Alice saw her seeded overdue loan and incoming request; Bob's request reached the new Mailpit as an email to the lender; the admin page showed nothing failed. 13 of 13 checks passed. Not covered by this: creating a Clerk app (the owner's existing app was used), Convex's interactive "start without an account" prompt (its non-interactive equivalent, `CONVEX_AGENT_MODE=anonymous`, was used), and pulling the Docker images (they were already present).

Not exercised: a run of the reminder workflow started by hand in the n8n editor (the scheduled path was tested instead), and the error page shown when a query fails.

Step 6, on 2026-10-30:

- `npm test` passes 74 tests. New: the admin view lists a delivery as "Retrying" with its error and attempt count, then "Failed" after the fifth attempt, and an n8n failure, with no email anywhere; users are refused. Loans show "Approval email sent to the borrower" and "Overdue reminder sent" once n8n writes them back.
- `npm run typecheck` and `npm run lint` pass. The pages are checked in a browser in step 8.

Step 5, on 2026-10-30, with `docker compose up -d` (n8n 2.45.7, Mailpit 1.32.0), the local Convex deployment and its secrets in `.env`:

- At start, n8n imported 3 credentials and 3 workflows and published all three; restarting re-imported them cleanly.
- Webhook: an unsigned and a forged request got 401, and no email was sent. A correctly signed request got 200 and the recipient's email reached Mailpit. A 10-minute-old but correctly signed request got 401. A pretty-printed body with accented letters, signed over its exact bytes, was accepted.
- Full path: Bob requested Ana's hedge trimmer through Convex. Convex delivered on the first attempt, Ana's email reached Mailpit, and n8n's signed write-back was recorded in Convex against Bob's request.
- Error workflow: a write-back that Convex refused (400, made-up event ID) failed the run after 3 tries; the error workflow recorded the failure in Convex and emailed the admin. Before the error workflow was published, n8n refused to run it.
- Failure and recovery: with Mailpit stopped, Bob requested Chloé's stand mixer. Each n8n run failed and its failure was recorded in Convex, while Convex retried. With Mailpit back, the third attempt was delivered and Chloé's email arrived. (That design changed in step 8: n8n now accepts the event before sending the email, so an inbox outage no longer makes Convex retry.)
- Reminders: after `npx convex run seed:run '{"you": "bob+clerk_test@example.com"}'`, the reminder workflow ran on a temporary every-minute schedule. The first run emailed Ben and Bob about their overdue loans and wrote back both reminders; the next run, a minute later, sent nothing. The 08:00 schedule was then restored.
- `n8n export:workflow` from the running instance matched the repository files (nodes, credential references, connections, settings), with no pinned data, and passed `check-workflows` with the real `.env` values.
- After raising Convex's timeout to 30 seconds and shortening n8n's email retries: with Mailpit stopped, n8n answered Convex with HTTP 500 within the timeout, and Convex scheduled its next attempt. (Replaced in step 8: n8n now answers before sending the email.)
- `npm test` passes 72 tests (3 new, for the seed); `node scripts/check-workflows.ts` passes, and its 5 tests pass.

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
