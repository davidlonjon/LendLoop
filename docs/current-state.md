# Current state

Updated: 2026-11-01. Phase: built. All 8 steps of the plan are done. LendLoop runs on the owner's Mac with every Setup step done, and the owner's hand test of 11 scenarios passed on 2026-11-01. An audit log of admin actions was added the same day (RULE-019). An engineering review against current practices followed: its first two steps, the tooling and the fixes, are done. The owner decided its third step on 2026-11-01 and approved its fourth, and an overnight session without the owner takes those on, then a list of improvements for the reviewers ("Next concrete action"). Left for the owner: the items under "For the owner to review", including their own paragraph in the README's "How I used AI" and a judgment on the layout.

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
- After the owner's review against the brief and the full job posting, on 2026-11-01: an audit log of admin actions and role changes, on the Admin page ([RULE-019](rules.md#rule-019)), and a production note that covers running on AWS, keeping the audit log, and named monitoring tools. The review found every requirement of the brief met; what is left before submitting is under "Next concrete action".
- Engineering tooling, on 2026-11-01, after a review against current practices: Prettier, Convex's ESLint rules and type-aware rules, `noUncheckedIndexedAccess`, a coverage report with thresholds, knip, Git hooks, Dependabot, a gitleaks allowlist, and CI that runs every check on Node 22.18 and 26 ([workflow](workflow.md#verification)).
- Tests for every rule, linked from the [index](behaviors.md). For [RULE-014](rules.md#rule-014) and [RULE-016](rules.md#rule-016) to [RULE-018](rules.md#rule-018), they cover Convex's side, and n8n's side was checked live.
- Three rules were settled by the owner during step 2 and recorded in [decision 0007](decisions/0007-rules-for-gaps-in-the-brief.md): an overdue tool stays lent out until returned ([RULE-005](rules.md#rule-005)), approval is refused once the start date has passed ([RULE-010](rules.md#rule-010)), and a loan can't be marked returned before it starts ([RULE-012](rules.md#rule-012)).

## Active objective and scope

LendLoop is built as described in SPEC. While the owner was away, the work went on without their input; the choices made meanwhile are listed under "For the owner to review". Whether to add a hosted demo is still open ([decision 0001](decisions/0001-run-everything-locally.md)).

From the night of 2026-11-01, a session works without the owner, on its own branch, through the overnight plan under "Next concrete action": the review's steps 3 and 4, which the owner decided, then improvements aimed at what the brief evaluates (code structure and clarity, security-minded thinking, UX and practicality, integration reliability, documentation). It follows the rules in [workflow](workflow.md#unattended-sessions) and records its choices under "For the owner to review".

Ideas the owner noted while testing, on 2026-11-01. They are proposals, not requirements, and nothing is planned for them:

- Notification emails could link to the request they are about: to approve or decline a new request, or to see a cancelled one. One-click approval from the email itself would act without a signed-in session, which [RULE-001](rules.md#rule-001) rules out unless it is designed for, for example with signed single-use links.
- Loan dates could be picked with a range picker (from and to in one calendar, as in hotel booking) instead of two date fields. Convex would keep checking the dates.

## Blockers and unknowns

**Settled in step 1**

1. Networking. The local Convex backend serves its client API on port 3210 and HTTP actions on port 3211, listening on all interfaces. A Convex action reached a container published on `localhost:5678` (HTTP 200). A container reached Convex on both ports through `host.docker.internal`, given `extra_hosts: ["host.docker.internal:host-gateway"]`, which Linux needs and Docker Desktop provides by default. From inside Convex, `host.docker.internal` does not resolve, so Convex must call n8n at `localhost:5678`.
2. The Clerk token. With Clerk's Convex integration on, the session token carries `aud: "convex"`, `iss` and `sub`, and no email or name. The owner added `email` and `given_name` to the session token claims on 2026-10-30 ([decision 0008](decisions/0008-profile-from-session-token-claims.md)). Convex now receives both, and rejects tokens with a bad signature.

**Settled in step 5**

3. The Crypto node (version 2) reads its HMAC secret from a `crypto` credential (from its source in the 2.45.7 image, and live). With Raw Body on, the Webhook node gives the exact bytes received, as base64 binary; Extract From File turns them into text for the HMAC. A pretty-printed body with accented letters, signed with `openssl`, was accepted.
4. `n8n import:workflow` keeps the IDs in the JSON: `publish:workflow --id=llRequestNotify1` found it, and the error workflow ran from the link in the other workflows' settings. Two catches: import can't replace a published workflow, so `n8n/start.sh` unpublishes everything first, and n8n 2.45 runs an error workflow only if it is published.
5. n8n calls the error workflow only when `mode !== 'manual'` (from `execution-lifecycle-hooks.js` in the image). Live, it ran for webhook runs that failed. A run started by hand in the editor was not tried. The README tells reviewers to stop Mailpit and request a tool to see it work.

**Known quirks**

- n8n doesn't make up a scheduled run it missed. On 2026-11-01 the owner's Mac slept from 06:12 to 08:11 UTC, so the 08:00 reminder run never happened and nothing ran until the next day's schedule or a run by hand. In production n8n runs on a machine that stays on.
- Stopping Mailpit (`docker compose stop mailpit`) empties its inbox: it keeps emails only while it runs. After the Mac sleeps, an open Mailpit tab can stop showing new emails until it is reloaded.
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
- `@clerk/nextjs` 7.9 logged that `createRouteMatcher` is deprecated; it is no longer used since 2026-11-01.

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
- ~~Delivery summaries on the admin page, and the reminder email ("due back on 2026-10-31"), show dates as `2026-11-10`, while the rest of the app shows `Nov 10`.~~ Done 2026-11-02, overnight item 9: both now write `Nov 10`, with the year outside the current one.

Choices made in the overnight session of 2026-11-02, also reversible:

- Overnight item 3, pagination: the past group of My requests and Incoming requests comes newest first within each status (returned, then declined, then cancelled), not strictly newest first, because the index sorts by status. Strict order would need a second index per side sorted by time, which Convex's lint discourages.
- Overnight item 3: the Admin page's "All loans" became two lists, "Current loans" and "Returned loans", one per status index, so each can be paginated.
- Overnight item 3: the request lists take an optional group; without one they return every request, which only the tests use.
- Overnight item 3: the public list's tools now come by category, then oldest first, instead of by category, then name, since pages follow the index.
- Overnight item 4: My requests also lists overdue loans first, in their own "Overdue" section, like Incoming requests. Both lists take the same groups, and an overdue section in one only would have needed two meanings of "approved". Approved now means current and upcoming loans; overdue ones are in the new group.
- Overnight item 4: the Admin page says how many loans are overdue in one line under its title ("3 loans are overdue.", in red when there are any), from a new admin query, `admin.summary`, that returns numbers only. Item 8 adds its other counts there.
- Overnight item 10: the placeholders' heights are fixed per list, measured on the seed data (a tool card 200 px, a listing 140, a request 74, a public item 50), so a page whose items are taller, such as a request with activity lines, still grows when they arrive, below the first item. The page header now aligns its title and controls to the top instead of the bottom, which moved All tools' title up 2 px to where the loading bar is.
- Overnight item 10: empty states offer Browse all tools (My requests), List a tool (Incoming requests, and All tools with nothing listed), List your first tool (My listings, which opens the form) and Clear filters (All tools with a search, category or toggle on). The public list and the Admin page's sections have no next step to offer and keep their sentence.
- Overnight item 9: the reminder email writes the due date as the app does ("Oct 31", "Dec 30, 2025" outside the current year), in UTC like every date in LendLoop, rather than a longer form for an email.
- Overnight item 9: the shared clock ticks only while a relative time is on the page, and the exact time shows on hover, as the audit log's already did.
- Overnight item 8: Retry is a fourth thing admins can do, beyond the three powers of [RULE-003](rules.md#rule-003). As the plan said, RULE-018 and RULE-019 changed and RULE-003 didn't: like seeing failed automations and the audit log, Retry is about the app's own deliveries, not other people's listings or loans. If RULE-003's "exactly three" should be read strictly, Retry belongs in an operator command instead.
- Overnight item 8: a retried delivery sends the event as it was first written (its tool name, dates and status then), not the loan as it is now, and the audit entry names its recipient and tool, since the log has no field for the email itself.
- Overnight item 8: the summary's failed automations are every failed delivery and n8n failure still on record, which nothing clears yet, each kind counted up to 100 ("99+" above 99). A retried delivery leaves the count.
- Overnight item 8: "Remove (admin)" on All tools is grey text with no border, red on hover; its confirmation keeps the red Remove listing button.
- Overnight item 7: the search uses a Convex search index on the name rather than a filter, because a filter can't match part of a name, and matching after reading would leave most pages empty. It searches names only, not descriptions, waits 300 ms after typing stops, and orders by best match. "Available today" is applied after reading, as on the public list, so a page can hold fewer tools.
- Overnight item 6: while the form shows a problem with the dates, Send request is disabled, so the message under the fields is the only one shown. The form and Convex use the same checks and messages (`requestDatesProblem` in `convex/lib/dates.ts`); only the overlap message differs, since the form names the booking ("Those dates overlap a booking, Nov 6 – Nov 8.") and Convex keeps its own.
- Overnight item 5: the overdue flag on My requests is a red dot, with "1 overdue loan" for screen readers, so that it doesn't read as a count of requests; the count on Incoming requests is a green pill, "99+" above 99, since `loans.counts` stops counting at 100.
- Overnight item 4: the lender's overdue loan shows Mark returned and the Overdue badge, with no extra sentence; only the borrower's card says when it was due and who to return it to.

## Next concrete action

The owner's hand test passed, the audit log included (evidence below). Before submitting:

1. The owner goes through "For the owner to review", writes their paragraph in the README's "How I used AI" and judges the layout.
2. `build` reaches `main` through a pull request, merged with Rebase and merge. On GitHub, `main` still holds only the first commit.
3. Reviewers get access: the repository is private. [Workflow](workflow.md#branches-commits-and-publishing) lists the steps before making it public (re-signing the commits, a secret scan).

The engineering review of 2026-11-01 (the Convex code, the frontend, and n8n with Docker, each against the official documentation; the main findings checked in the code) proposed four steps. Step 1, the tooling, and step 2, the fixes, are done (evidence below); each problem in step 2 that could be reproduced was, before its fix. The others:

2. Fix, each with a test that fails first where Convex can test it:
   - ~~No HTTP security headers: no Content-Security-Policy, no protection against framing, no `nosniff` or `Referrer-Policy`, and `X-Powered-By` is sent.~~ Done 2026-11-01.
   - ~~An outbox row stays pending forever if `deliver` dies before `recordAttempt` (Convex runs a scheduled action at most once). With no attempt yet, it never shows on the Admin page, and the list of retrying rows keeps the oldest 50, not the newest.~~ Done 2026-11-01.
   - ~~n8n: a multipart POST makes "Raw body as text" fail before the signature check, which starts the error workflow: a failure row and an admin email per request, with no secret needed. From reading n8n's source, not reproduced.~~ Done 2026-11-01.
   - ~~n8n: one rejected reminder address makes "Send the reminder" retry the whole batch, so some borrowers get duplicates, the rest none, and nothing is recorded. From reading n8n's source, not reproduced.~~ Done 2026-11-01.
   - ~~`convex/http.ts` answers any error that isn't a `ConvexError` with 400 and doesn't log it.~~ Done 2026-11-01.
   - ~~A missed 08:00 run leaves no trace, and neither container restarts after a reboot (no `restart:` policy).~~ Done 2026-11-01.
   - ~~The README overstates two things: the signing secrets also stay in the n8n container's environment, and n8n doesn't log the requests it rejects.~~ Done 2026-11-01: the n8n process doesn't have the secrets, but `docker inspect`, PID 1 and `docker compose exec` shells do.
   - ~~n8n keeps the data of failed runs (emails, first names) for its default 14 days, and a failure's detail can carry an email address from an SMTP error.~~ Done 2026-11-01.
   - ~~Frontend: keyboard focus is lost when forms open and close; error pages exist only under `(signed-in)`; `EnsureCurrentUser` keeps an old error after sign-out; Cancel stays enabled while saving; Clerk's `createRouteMatcher` is deprecated.~~ Done 2026-11-01.
3. The owner's call, since rules would change: an overdue loan doesn't block a new request or approval for the same tool ([RULE-005](rules.md#rule-005) against [RULE-009](rules.md#rule-009) and [RULE-010](rules.md#rule-010)), and limits on listings and pending requests per user. Decided by the owner on 2026-11-01: an overdue loan blocks both, and the limit is 10 of each. Items 1 and 2 of the overnight plan.
4. ~~As time allows: paginate the lists before they reach Convex's read limits, add return validators to the public functions, and make `scripts/check-workflows.ts` read quoted and `export` lines in `.env`.~~ Approved by the owner on 2026-11-01. Done 2026-11-02, as item 3 of the overnight plan.

**Overnight plan, from 2026-11-01**

Work on the branch `overnight-2026-11-02`, created from `build` after the commit that added this plan, under the rules in [workflow](workflow.md#unattended-sessions). Take the items in order. Each one ends in its own commits, with every check passing and its documents updated, and leaves the app working. An item that can't be finished cleanly is reverted, recorded here, and skipped.

Decided by the owner:

1. ~~**An overdue loan blocks its tool**~~ Done 2026-11-02. (Changes [RULE-009](rules.md#rule-009) and [RULE-010](rules.md#rule-010)). While a tool has an overdue loan (approved, not returned, end date before today, as in [RULE-013](rules.md#rule-013)), Convex refuses a new request for it and refuses to approve any pending request for it, saying the tool hasn't been returned from its last loan yet. The simplest form: in the overlap check, an overdue loan has no end, which is how [RULE-005](rules.md#rule-005) already treats it for the public list. Pending requests are not declined automatically: the lender can still decline them, and approve them once the tool is marked returned. In the app, the All tools card says the tool is overdue (not "Lent out" with a past "Booked" range) and offers no Request to borrow; on Incoming requests, a pending request for such a tool shows why it can't be approved yet, instead of Approve. Tests first: a request refused, an approval refused, and both accepted again after Mark returned.
2. ~~**Limits per user**~~ Done 2026-11-02 as [RULE-020](rules.md#rule-020). A new rule after [RULE-019](rules.md#rule-019): at most 10 active listings per user (removed ones don't count) and at most 10 pending requests per borrower, admins included. Convex refuses the 11th with a message that says what to do ("Remove a listing to add another.", "Cancel a request or wait for answers."). Both limits are constants in one place. Counting pending requests needs an index on borrower and status. Tests: the 10th is accepted, the 11th refused, and removing a listing or cancelling a request frees a place. The README's security section names the limits as protection against abuse.
3. ~~**The review's step 4.**~~ Done 2026-11-02.
   - Paginate the lists that grow without bound, with Convex's `paginate` and `usePaginatedQuery` and a "Show more" button: `tools.listAll`, `tools.listMine`, `tools.listPublic`, `loans.listMine`, `loans.listIncoming`, `admin.listLoans`, `admin.listLenders` (which reads every tool) and `admin.listAuditLog`. Keep the groups on My requests and Incoming requests (one paginated list per group is the simplest). Where one page still reads more documents than it returns, such as a tool's approved loans for its availability, say in [architecture](architecture.md) why that stays bounded. The fields returned don't change ([RULE-005](rules.md#rule-005), [RULE-015](rules.md#rule-015)).
   - Return validators (`returns:`) on every public query and mutation, listing exactly the fields the rules allow, so that a field added by mistake fails.
   - `scripts/check-workflows.ts` reads `KEY="value"`, `KEY='value'` and `export KEY=value` lines in `.env`, with tests.

Proposed by the review of 2026-11-01, for the reviewers. The owner asked for them to be done overnight; each one is reversible and goes under "For the owner to review". In order of value:

4. ~~**Overdue loans are actionable.**~~ Done 2026-11-02. The borrower's card on My requests says when the tool was due and who to return it to ("Due back Oct 31. Please return it to Dev."). Incoming requests lists the lender's overdue loans first, with Mark returned. The Admin page shows how many loans are overdue.
5. ~~**Counts in the navigation.**~~ Done 2026-11-02. Incoming requests shows how many requests wait for the lender's answer, and My requests flags an overdue loan. One small query that returns numbers only. A new public function must be added to `convex/access.test.ts`.
6. ~~**The request form checks dates as they are typed:**~~ Done 2026-11-02. start today or later, end on or after start, no overlap with the tool's booked ranges (already sent to the page), and the number of days. Convex still checks everything. No range picker: that is an owner idea with nothing planned.
7. ~~**Searching All tools.**~~ Done 2026-11-02. A search box on the tool name next to the category filter, and an "Available today" toggle. Pick whichever is simplest to explain once the list is paginated: a Convex search index, or filtering in the query.
8. ~~**The Admin page.**~~ Done 2026-11-02. A summary line at the top (overdue loans, failed automations, deliveries retrying). A Retry button on a failed delivery that puts the row back to pending with its attempts reset and schedules it; admins only, enforced in Convex, recorded in the audit log ([RULE-018](rules.md#rule-018) and [RULE-019](rules.md#rule-019) updated). The "Remove (admin)" buttons on All tools take a quieter style, so an admin's page isn't a column of red buttons.
9. ~~**Times and dates.**~~ Done 2026-11-02. "2 hours ago" updates while the page stays open (one shared clock, ticking each minute). Dates show the year when it isn't the current one. The Admin page's delivery summaries use the app's date format (the cosmetic item under "For the owner to review"); the reminder email's format changes only if the exported workflow still passes its checks.
10. ~~**Loading and empty states.**~~ Done 2026-11-02. Skeleton cards instead of "Loading…", with no layout jump when the data arrives. Empty states offer the next step where there is one, such as List a tool on My listings.
11. **Accessibility and polish.** Run Lighthouse (accessibility and best practices) on every page, signed out and in, at desktop and phone width. Fix what it reports, contrast first (the badges, grey text on the off-white background), aiming at 100 for accessibility. Replace the default favicon with one in LendLoop's green if it is still Next.js's. Record the scores before and after.
12. **Retention.** Delivered and failed outbox rows keep the recipient's email and first name for good. A daily cron clears both from rows older than 30 days, keeping the type and status that the activity labels read. A new rule with tests, and the README's data-minimization section says what is kept and for how long.
13. **End-to-end tests** with Playwright and `@clerk/testing` (the two new development dependencies allowed): signed out, the home page shows tools without owner details; signed in, a lender lists a tool, a borrower requests it from today, the lender approves and then marks it returned, and the borrower sees each status. `npm run test:e2e` runs them against `npm run dev` and the local Convex deployment. They need Clerk keys, so without them they skip with a message saying why; CI doesn't run them, and [workflow](workflow.md#verification) says so.
14. **The README for a reviewer who won't run the app.** Screenshots in `docs/images/`, taken with the seed data (example.com addresses only, nothing from `.env`): All tools, Incoming requests with a pending request, My requests with an overdue loan and its reminder activity, the Admin page, an email in Mailpit, and the n8n workflow canvas if it can be captured. A short "Five-minute tour" that names, for each part of the brief, where to see it and the rule that enforces it, linking to SPEC and the rule index rather than copying them.
15. **Investigate the header.** Right after signing in, opening `/tools` directly showed "Sign in" in the header while the page showed signed-in content: the header reads Clerk's state (`<Show>` in `app/layout.tsx`), the page Convex's. Seen once, on 2026-11-01. Try to reproduce it; if it is real, make the header follow one source. Record the result either way.

Not for the overnight session, because only the owner can do them: their paragraph in "How I used AI", judging the layout, a hosted demo, merging into `main`, re-signing the commits, making the repository public, and the application email.

Notes for whoever continues:

- Setup is complete on the owner's Mac: they signed up as `david+clerk_test@example.com`, are an admin, and the demo data includes them. A second user, `emma+clerk_test@example.com`, was created for the test.
- To start everything again: `docker compose up -d` (the containers and n8n's volume are kept), then `npx convex dev` and `npm run dev`, each in its own terminal. The local deployment, `anonymous-LendLoop` in `.convex/local`, keeps its data and all four settings.
- Clerk test addresses such as `you+clerk_test@example.com` accept the code `424242`, which makes it quick to sign up several users.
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

Overnight session, on 2026-11-02, in a Claude Code cloud container (Node 22.22), with the app set up from the README: the environment's Clerk keys, new signing secrets, a new local Convex deployment (`CONVEX_AGENT_MODE=anonymous`), n8n and Mailpit in docker-compose, `npm run dev`, four Clerk test users signed in through the browser, Dana made admin, and the seed with Alice in it. Every check under [workflow](workflow.md#verification) passed before the first change, except `gitleaks`, which isn't installed in the container; the staged files were checked by hand before each push instead.

- Item 1, an overdue loan blocks its tool: two new tests failed before the change (a request refused, an approval refused, both accepted after Mark returned), and pass after. An admin test whose setup requested an overdue tool was reordered. In Chromium, at 1280 and 390 px: the seeded overdue Ladder and Wheelbarrow show "Overdue", say why, and offer no Request to borrow; on Alice's Incoming requests, Dev's request for her overdue Garden hose (an overdue loan added with `npx convex import`) showed the reason instead of Approve, kept Decline, and could be approved once Alice marked the hose returned. 18 of 18 checks, no console errors.
- Item 3, pagination: the eight lists read one page at a time. Two new tests (pages split as asked; each request group holds only its statuses); the 34 test calls to the lists read one whole page through a fixture helper; the access test's sample arguments carry pagination options. The past group needs a filter, which Convex's lint flags; it is kept, with the reason beside it. In Chromium, with 12 temporary tools added (21 active): All tools showed 20, then 21 after Show more, and no button after that; the category filter started a new list; the public list's first page held 17 (lent-out tools left out after reading) and Show more added the rest; My requests, Incoming requests and the Admin page (lenders, current loans, returned loans, audit log) showed their groups; All tools and the Admin page fit 390 px. 20 of 20 checks, no console errors. The temporary tools were then removed.
- Item 2, limits per user ([RULE-020](rules.md#rule-020)): four new tests (`convex/limits.test.ts`); three failed before the change, and the fourth, that approved requests don't count, guards the count. Convex's lint rule against duplicate indexes flagged the old `by_borrower` index once `by_borrower_and_status` existed, so My requests now reads the new one; it still groups by status, newest first in each. In Chromium, Bob, with 10 pending requests, saw the refusal on the card of an 11th, and Alice, with 10 listings, saw it in the List a tool form.
- Item 3, `.env` lines: `scripts/check-workflows.ts` now reads `KEY="value"`, `KEY='value'` and `export KEY=value`, and skips comments. One new test, which failed before the change (quoted values kept their quotes, an `export` line was read whole, a comment was read as a value). The check still passes on this setup's `.env`, with 2 values.
- Item 4, overdue loans are actionable: two tests changed or added first and failed (a new overdue group on both request lists, holding only overdue loans, which the approved group no longer holds; `admin.summary` counts 2 overdue loans of 4, refuses a user, and is listed in the access test), then passed. In Chromium, at 1280 and 390 px, with an overdue loan from Alice to Bob added with `npx convex import`: Alice's My requests opened with an Overdue section holding the seeded wheelbarrow and "Due back Oct 31. Please return it to Dev."; her Incoming requests opened with an Overdue section holding Bob's hose, with Mark returned; Dana's Admin page said "3 loans are overdue.". Bob's card said to return the hose to Alice. After Alice marked it returned, her Overdue section went away, the hose showed under Past as Returned, Bob's sentence went away and the Admin page said 2. 23 of 23 checks, no sideways scrolling, no console errors.
- Item 5, counts in the navigation: a new test failed first, then passed (`loans.counts` gives the lender's pending requests and the borrower's overdue loans, as numbers, and leaves out approved, declined and returned ones); the access test lists the new function. In Chromium, at 1280 and 390 px, with a request from Bob for Alice's hose: Alice's navigation read "Incoming requests 1", named "Incoming requests, 1 waiting for your answer", and My requests had a red dot named "1 overdue loan" for her seeded wheelbarrow; Bob's links had neither; the header fit 390 px. When Alice declined the request on Incoming requests, the count went away without a reload. 12 of 12 checks, no console errors.
- Item 6, dates checked as they are typed: four new tests (`convex/dates.test.ts`) failed first, for the date checks the form and Convex now share, then passed; the request mutation's own tests pass unchanged. In Chromium, as Bob on the cordless drill (booked Nov 6–8), at 1280 and 390 px: today to today read "1 day"; a start inside the booking, or a range around it, read "Those dates overlap a booking, Nov 6 – Nov 8.", marked both fields invalid and disabled Send; three free days read "3 days"; an end before the start, a past start and an empty date each showed their message. A valid request was still sent, then cancelled. 22 of 22 checks, no sideways scrolling, no console errors.
- Item 7, search on All tools: two new tests failed first, then passed (the search finds whole words and a prefix of the last one, within a category, never a removed tool; "available today" leaves out a lent-out tool, with or without a search). Convex added the search index to the local deployment, and live calls matched the tests. In Chromium, as Bob, at 1280 and 390 px: typing "dri" left only the cordless drill and kept the focus in the box; "garden" found the hose, not the hedge trimmer in the Garden category; a removed tool's name found nothing; Available today left out the camping stove, the ladder and the wheelbarrow; Garden with Available today showed the hose and the hedge trimmer; no match showed the empty state; clearing the filters brought back all 9 tools. 18 of 18 checks, no sideways scrolling, no console errors.
- On the way, the data model in [architecture](architecture.md#data-model) still listed the loans' old lender index; it now names `by_lender_and_status`.
- Item 8, the Admin page: tests changed or added first and failed (the summary's three counts, while a delivery is retried and after it fails; an admin's retry of a failed delivery, from attempt 1, delivered with the same event ID, refused to a user and for a row not marked failed, and recorded in the audit log naming Bob and the drill; the access test lists `admin.retryDelivery`), then passed. Live, with a failed delivery of Dev's approval email added with `npx convex import`: Convex refused Bob's call to retry it. In Chromium, at 1280 and 390 px, Dana's Admin page read "2 overdue loans · 1 failed automation · No deliveries retrying" with a Retry button on the delivery, and "Remove (admin)" on All tools was grey text with no border. With the n8n container stopped, Retry turned the row into "Retrying, attempt 1 of 5" and the line into "1 delivery retrying"; after `docker start`, n8n took over a minute to start, so attempts 2 and 3 failed and attempt 4, 5 minutes later, delivered it: the line went back to none, Dev's "Approved: Garden hose" email arrived in Mailpit, and the audit log read "Dana retried a failed email to Dev about “Garden hose”". 16 of 16 checks, no console errors. A first run, before the line's separators were moved out of the counts, failed 8 checks on the text match alone; its retry was delivered the same way.
- Item 9, times and dates: dates already showed the year outside the current one (since 2026-10-30). The admin view now returns a delivery's dates apart from its summary, and its test failed first, then passed; a new test runs the reminder workflow's own code from its exported JSON and failed first ("due back on 2026-10-31"), then passed ("Oct 31", and "Dec 30, 2025" for last year). `check-workflows` passes. In Chromium: Bob's request for next January read "Jan 4, 2027 – Jan 5, 2027" at 1280 and 390 px; Dana's Admin page wrote the failed delivery as "Approval email to the borrower · Garden hose (Nov 3 – Nov 4)" at both widths; an audit log time read "4 minutes ago", then "5 minutes ago" 65 seconds later without a reload. 11 of 11 checks, no console errors; the request was cancelled and the delivery retried afterwards. After `docker restart`, n8n imported the changed workflow (its export holds the new code), and n8n's own Node (26.12.1) formats the two dates as the test expects. Not checked live: an email from the changed workflow. `n8n execute` refuses a workflow that starts on a schedule ("Missing node to start execution"), and running it from the editor needs an n8n account, which this container's n8n doesn't have; the next 08:00 UTC run will send it.
- Item 10, loading and empty states: no Convex change, so no new tests. In Chromium, with the processor slowed sixfold so the loading states last, at 1280 and 390 px, as Alice: on All tools, My listings, My requests and Incoming requests, the sign-in gate's bar sat where each page's title landed, the page's own placeholders showed, and the first real item landed where the first placeholder had been, to the pixel; the same on the home page's public list, signed out. As Carol, who has nothing yet: My requests offered Browse all tools; Incoming requests offered List a tool, which led to My listings, whose List your first tool opened the form; an empty category, and then a search with the toggle, offered Clear filters, which emptied all three and brought the tools back. 40 of 40 checks. A first run failed 6, all because it measured the gate's placeholder, which then drew a title and items, and a second failed 1, All tools' title 2 px below the bar on desktop, both fixed as above. The all-pages check passed 24 of 24, no console errors.
- Item 3, declared results: every public query and mutation has a `returns:` validator, from `convex/lib/views.ts`, and a new access test fails if one lacks it. With an extra field planted in `tools.listAll` (then removed), 4 tests failed on the validator. On the local Convex, each list answered as Dana without a validator error, and every page, signed out and as Alice and Dana, at 1280 and 390 px, loaded with no console errors (24 of 24 checks).

The frontend fixes, on 2026-11-01, in Chrome against `npm run dev`, signed in as David (admin):

- Signed out, `/listings` stays on its address and shows a sign-in button; signing in through the modal from there shows the page. `/nope` answers 404 with the app's page. Clerk's deprecation warning no longer appears in the dev server's log.
- Where the keyboard focus lands (`document.activeElement`): List a tool opens on the name field and Cancel returns to List a tool; the same for Edit; Remove opens on "Keep it", inside a group named by the question, and "Keep it" returns to Remove; Request to borrow opens on the start date and Cancel returns to it; after Send request, the "Request sent" message (`role="status"`) has the focus. The request (Jigsaw, Dec 30–31) was cancelled afterwards.
- Right after Send request is clicked, Cancel and Send are both disabled.
- No form field of the app lacks a `name`. Chrome flagged the tool form's `name="name"` as a person's name for autofill, so the field is now `toolName` with `autocomplete="off"`.
- With a temporary throw (removed), a failing home page list showed `app/error.tsx` under the header, and a failing navigation showed `app/global-error.tsx` with its own title and the app's styles.
- Signing out left no banner and no console error. `EnsureCurrentUser`'s failure path wasn't triggered live: it now follows Convex's `useStoreUserEffect` (the Clerk user ID among the dependencies, a cleanup that clears the error and ignores a late answer).

Missed reminder runs and restarts, on 2026-11-01: tests cover an overdue loan without a reminder at 09:20 (one failure recorded, however often the check runs), the next day once reminded (nothing new), and no overdue loan (nothing). On the local backend, `automation:checkReminders` ran and recorded nothing, since both overdue loans had that day's reminder; the daily cron itself wasn't observed firing. With `restart: unless-stopped`, killing the n8n process inside its container made Docker restart it (restart count 1), and the webhook answered again.

n8n retention, on 2026-11-01: after recreating the container, `printenv` shows `EXECUTIONS_DATA_MAX_AGE=72` and `EXECUTIONS_DATA_PRUNE=true` (names and defaults read from n8n 2.45.7's config code), and `n8n export:workflow` shows the address masking in the imported error workflow. The masking itself is tested by running the workflow's code on a mail server's refusal; it wasn't triggered live, since Mailpit accepts every address.

The n8n fixes, on 2026-11-01, against the running containers. Both problems were reproduced first:

- An unsigned multipart POST to the notification webhook got `500 "Error in workflow"` and added a failure row in Convex and an admin email. After the fix, a multipart form (with a file, or fields only), a urlencoded form and a `text/plain` body each got 401, with no failure row and no email. A signed notification from Convex was still delivered at the first attempt, recorded and emailed.
- With two overdue loans and the second borrower's address made unsendable (`not an address` in the dev data, put back afterwards), and the reminder workflow on an every-minute schedule for one run: before the fix, the first borrower got 3 copies of the reminder, the second none, nothing was recorded, and the run failed at "Send the reminder". After, the first borrower got one reminder, recorded, then the run failed at "Fail the run" with `1 of 2 reminders weren't sent (loans <id>): No recipients defined`, which the error workflow recorded and emailed.

Write-back errors, on 2026-11-01: a test stores two events with one key, so that recording a third throws inside Convex; the endpoint answers 500 and logs the error, where it answered 400 before. Against the local backend, signed write-backs that were malformed (no key, `loanId: null`, a bare string) got 400 "The event doesn't have the expected fields.", and ones that broke a rule got 400 with the rule's message, which shows a `ConvexError` still reaches `http.ts` intact.

Stuck deliveries, on 2026-11-01, against the local Convex backend: with `N8N_WEBHOOK_URL` pointed at a stand-in that accepts the request and never answers, a new request's delivery attempt was under way when the backend was killed (`kill -9`). After the restart, the attempt's job was `failed` ("Transient error while executing action") and its row `pending` with no attempt, which is where it stayed before this fix. With the address restored, the five-minute sweep counted the attempt as failed, the retry 10 seconds later went through n8n, the row became `delivered` after 2 attempts, and the email reached Mailpit. The tests cover a stopped attempt, a stopped last attempt, attempts still waiting or done, and the newest 50 of more than 50 retrying deliveries.

The security headers, on 2026-11-01:

- `curl` shows the Content-Security-Policy on pages (with a nonce, the Convex address, `frame-ancestors 'none'`, and `'unsafe-eval'` only in development), `nosniff`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy` on pages and static files, and no `X-Powered-By`.
- In a browser, in development and in a production build: the public list loaded from Convex, sign-in through the modal (with the email code), All tools, My requests, the Admin page, the user menu and sign-out, with no policy violation in the console. The first run showed two: Clerk's scripts had no nonce until `ClerkProvider` got `dynamic`, and a `data:` image Clerk draws was blocked until `img-src` allowed it.

The engineering tooling, on 2026-11-01:

- Every CI step passed in clean Linux containers on Node 22.18 and 26, run on a copy of the committed files: `npm ci`, the format check, lint, the type checks, the tests with coverage (97.9% of statements and 88.9% of branches in `convex/`), both checkers and their tests, knip, `npm audit --omit=dev` (no vulnerabilities) and the build without Clerk keys. `actionlint` passes. The workflow itself hasn't run on GitHub yet: it first runs on a pull request.
- The gates fail when they should: coverage under a 99.5% threshold exits 1, and a public query with no access check is reported by `@convex-dev/require-access-control`.
- gitleaks finds nothing in the whole history. Its allowlist was first written with a `paths` entry, which a probe showed would hide a real secret anywhere in `n8n/start.sh`; the committed version uses a regex only, and the probe's literal secret is still reported.
- `noUncheckedIndexedAccess` showed that raising `MAX_ATTEMPTS` alone would have scheduled a retry with an undefined delay: it is now derived from `RETRY_DELAYS_MS`. The new lint rules led to table names in every `db.get` and `db.patch`, two indexed queries instead of `.filter` in `tools.remove`, an `(ownerId, removedAt)` index for `tools.listMine`, `void` on the eight handlers whose promise is ignored on purpose (`useRunner` never rejects), and the removal of the unused `currentLoan`. The 79 tests still pass, and the local deployment took the new index.
- The reformatting is its own commit, listed in `.git-blame-ignore-revs`.

The audit log ([RULE-019](rules.md#rule-019)), on 2026-11-01:

- `npm test` passes 79 tests (5 new). The four in `convex/admin.test.ts` failed before the code existed. Three faults were then planted one at a time, and each made tests fail: an owner's removal of their own listing logged (1 failure), a Trusted Lender change not logged (2), a role set to the role it already had logged (1).
- `npm run typecheck`, `npm run lint` and `node scripts/check-docs.ts` pass. The local deployment took the new table and function, and kept its data.
- In the owner's browser, signed in as David (admin): he unmarked Ana and Chloé, marked Ben, and removed Chloé's circular saw; an operator then made Emma an admin and a user again with `users:setRole`. The Admin page's audit log showed those six entries newest first, with first names and the listing's name, and the stored rows held IDs only. Admin actions taken before 2026-11-01 18:25 KST, including those of the hand test below, predate the log and are not in it.

Review against the brief and the full job posting, on 2026-11-01: the posting's take-home section matched the archived brief word for word. Every requirement of the brief was found met, from the code, the checks and the hand test below. The posting also asks for things outside the repository, kept with the application rather than here.

The owner's hand test, on 2026-11-01, on their Mac, in their browser, signed in as David (admin) and Emma (user), after the seed. 11 of 11 scenarios passed (a twelfth, for the audit log, is above); Mailpit and the Convex tables were checked alongside:

1. Signed out, the home page listed the 6 tools free today, with name and category only; the overdue ladder and wheelbarrow and the camping stove lent out now were hidden; `/tools` asked to sign in.
2. David's request for Ana's drill overlapping Dev's approved loan was refused; a request for other dates went through, and Ana's email didn't name him.
3. David cancelled his pending saw request, and Chloé was emailed.
4. Emma's request overlapping Dev's pending one for David's hose went through; David approved Dev's, and Emma's became Declined. Dev and Emma were each emailed; the loan, starting later, offered no Mark returned.
5. Emma approved David's request for her jigsaw from today, the tool left the public page, David had no Mark returned, and Emma's Mark returned brought it back. Each step emailed the other party, and the loan showed "Approval email sent to the borrower".
6. David cancelled an approved loan that hadn't started, and Emma was emailed; his loan in progress offered no Cancel.
7. David edited his listing; a description of spaces passed the browser and was refused by Convex; the name field stopped at 80 characters; Emma had no Edit or Remove on his tool.
8. The reminder workflow, run by hand from the n8n editor, emailed Ben and David and wrote back two `reminder:<loanId>:2026-11-01` keys; a second run stopped at "Get overdue loans" and sent nothing. The 08:00 UTC run had been missed while the Mac slept (Known quirks).
9. As admin, David saw loans with first names only, set and removed Chloé's Trusted Lender mark, and removed Ana's drill: Dev's approved loan that hadn't started and David's pending request became Cancelled, both emailed. Removing Ben's stove kept its loan in progress in All loans.
10. Emma had no Admin link, `/admin` refused her, and she had no Remove on other people's tools.
11. With n8n stopped, Emma's request showed as Retrying on the Admin page; after n8n restarted, the third attempt delivered it and Chloé received one email. With Mailpit stopped, n8n accepted the event, the email failed after 3 tries, and the Admin page showed the failed run ("Send the email: The host is unreachable"); a minute after Mailpit returned, no late email had arrived.

The rest of the setup on the owner's Mac, on 2026-11-01:

- The owner signed up through the Clerk modal with a `+clerk_test` address and the code `424242`, and their record was created with their email but no first name: the Clerk app didn't ask for names at sign-up. Under User & authentication → User model, the owner turned on First and last name, required, and added theirs. A session token minted afterwards carried `given_name`, and the next page load stored it. The README's Setup step 1 now names that setting.
- Step 6: `users:setRole` made the owner an admin. Step 7: `seed:run` with their email answered "Added 4 neighbors, 9 tools and 9 requests, 3 of them involving" them.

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

- Signed out: the home page shows the tagline and the available tools; opening `/tools` redirected to Clerk's sign-in page (since 2026-11-01 it shows a sign-in button instead).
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
