# Architecture

Status: as built (steps 1 to 6 of the plan, 2026-10-30). Sections move to "as built" as the code lands. Reasons for the main choices are in the [decision records](decisions/README.md), and exact behavior is in [rules](rules.md).

## Stack

Pinned to exact versions in `package.json` (current on 2026-10-30):

- Next.js 16.4.3 and React 19.3.0, with TypeScript 5.9.3 and Tailwind CSS 4.3.3
- `@clerk/nextjs` 7.9.22
- `convex` 1.48.0
- Vitest 5.0.5 with `convex-test` 0.0.66 for tests

- n8n 2.45.7 (image `docker.n8n.io/n8nio/n8n:2.45.7`, n8n's stable release on 2026-10-30) and Mailpit 1.32.0, in docker-compose, each image pinned by its digest as well as its tag, and each container without Linux capabilities or a way to gain privileges

- shadcn/ui components in `components/ui/` (on Radix, through the `radix-ui` package), lucide icons, sonner for toasts, react-day-picker for the calendar, and Plus Jakarta Sans, since the redesign of 2026-11-02 ([decision 0009](decisions/0009-ui-redesign.md)). LendLoop's colours are tokens in `app/globals.css`, light and dark, and components use them by name (`bg-primary`, `text-muted-foreground`).

Many tutorials describe older versions. Next.js 16 uses `proxy.ts` where older versions used `middleware.ts`, and n8n 2 blocks environment variables in Code nodes by default. The Next.js docs for the installed version ship in `node_modules/next/dist/docs/`.

## Components

| Part | Job | Runs |
|---|---|---|
| Next.js (App Router) | Pages and forms. No rules of its own: it shows what Convex returns. | `localhost:3000` |
| Clerk | Sign-up and sign-in. Tells Convex who the caller is. | Clerk's cloud (development app) |
| Convex | Database and every rule ([RULE-001](rules.md#rule-001)). Sends events to n8n and serves HTTP endpoints for it. | Local deployment started by `npx convex dev`, with no Convex account: client API on port 3210, HTTP actions on port 3211 |
| n8n | Three workflows: request notifications, daily overdue reminders, error handling. `n8n/start.sh` imports them from the repository and publishes them at every start. | docker-compose, `127.0.0.1:5678` |
| Mailpit | Local inbox that receives every email. | docker-compose, `127.0.0.1:8025` (SMTP on `mailpit:1025` inside Docker) |

```mermaid
flowchart LR
  Browser -->|pages| Next[Next.js]
  Browser -->|sign-in| Clerk
  Next -->|queries and mutations, with the Clerk token| Convex
  Convex -->|signed webhook| n8n
  n8n -->|signed HTTP calls: overdue list, write-backs| Convex
  n8n -->|SMTP| Mailpit
```

## Identity (as built)

1. Clerk signs the user in, in a modal on the home page.
2. `ConvexProviderWithClerk` sends the Clerk session token with every Convex call. The token carries `aud: "convex"`, `iss`, `sub` (the Clerk user ID), `email` and `given_name` ([decision 0008](decisions/0008-profile-from-session-token-claims.md)).
3. Convex checks the signature, issuer and audience against `convex/auth.config.ts`, which reads the issuer from the `CLERK_FRONTEND_API_URL` environment variable.
4. On the first signed-in visit, the `EnsureCurrentUser` component calls `users.ensureCurrent`, which creates the user's record with role `user` ([decision 0003](decisions/0003-roles-live-in-convex.md)). Later visits refresh the email and first name.
5. Every other public function starts with `requireUser` or `requireAdmin` from `convex/lib/auth.ts`, which find the caller's record from the token's `sub`.
6. An operator grants or removes admin with `npx convex run users:setRole`, an internal function the browser cannot call ([RULE-002](rules.md#rule-002)).

`proxy.ts` runs Clerk's middleware so pages know who is signed in. It enforces nothing: every rule is in Convex. It also sets each page's Content-Security-Policy, with Clerk's helper: a nonce per request, which Next.js and Clerk put on their scripts (hence `<ClerkProvider dynamic>` in the root layout), the Convex deployment's address, and `frame-ancestors 'none'`. `next.config.ts` adds the headers that need no nonce to every response.

## Pages (as built)

| Path | Page | Calls |
|---|---|---|
| `/` | The landing page: the tagline and "Sign in to lend or borrow", "How it works" in three steps, the tools available today as cards with their name and category, and what LendLoop keeps private | `tools.listPublic` |
| `/tools` | All tools as photo cards, with availability, a search on the name, category chips and an "Available today" switch; each card opens the tool's page | `tools.listAll` |
| `/tools/[toolId]` | A tool's page: its photo, details and lender, and a booking card with a range calendar where booked days can't be picked, which checks the dates as they are picked and shows the number of days; Remove for admins | `tools.get`, `loans.request`, `tools.remove` |
| `/listings` | My listings as cards with a picture, each with View, Edit and Remove; List a tool and Edit open the form in a side panel, where a photo can be added, changed or removed, and `/listings?new=1` opens it from anywhere | `tools.listMine`, `photos.upload`, `photos.discardUpload`, `tools.create`, `tools.update`, `tools.remove` |
| `/requests` | My requests, in four groups (overdue, waiting, approved, past), each with Show more, and Cancel when allowed; an overdue loan says when it was due and who to return it to | `loans.listMine`, `loans.cancel` |
| `/incoming` | Incoming requests, overdue loans first: Approve, Decline, Mark returned | `loans.listIncoming`, `loans.approve`, `loans.decline`, `loans.markReturned` |
| `/admin` | Three counts (overdue loans, failed automations, deliveries being retried), then tabs: Loans (current or returned), Lenders with the Trusted Lender mark, Automations (failed deliveries with Retry, and failed n8n runs) and the Audit log. Removing a listing is on the tool's page | `admin.summary`, `admin.listFailedAutomations`, `admin.retryDelivery`, `admin.listLenders`, `admin.setTrustedLender`, `admin.listLoans`, `admin.listAuditLog` |

- The signed-in pages live in the `app/(signed-in)` route group. They render no data on the server, so no route is protected in `proxy.ts`: `SignedInGate` shows a signed-out visitor a sign-in button, which opens the same Clerk modal as the home page, and renders the page only once Convex has the Clerk token and the user's record exists, so its queries don't fail while a first visit is being set up. Clerk deprecated `createRouteMatcher`, which this replaces, and a hand-kept list of protected paths could miss a new page.
- The signed-in pages sit in a frame (`components/AppShell.tsx`): a sidebar on wide screens, a top bar with the theme menu and List a tool, and a tab bar at the bottom of phones. Who is signed in, the Admin link and the counts come from Convex in the browser, like the pages, so the frame and the page never disagree. The public pages have their own header (`components/PublicHeader.tsx`), a client component too.
- The navigation shows how many requests wait for the lender's answer beside Incoming requests ("99+" above 99) and a red dot beside My requests while one of the person's loans is overdue, with the same words for screen readers (`loans.counts`). Both update without a reload.
- Light, dark, or the device's setting, from the theme menu. The choice stays in the browser's storage; a script in `<head>`, carrying the request's nonce, sets the `dark` class before the first paint (`lib/theme.ts`, `lib/theme-script.ts`).
- While a list loads, grey placeholders of about the same size as its items stand in for it (`Skeleton` in `components/common.tsx`), so the items land where the placeholders were; `SignedInGate` draws only a bar where the page's title will be, until the page can draw its own. An empty list says what to do next where there is a next step, such as Browse all tools on an empty My requests.
- Relative times ("2 hours ago") share one clock that ticks each minute while one is on the page, so they stay true without a reload (`components/RelativeTime.tsx`). Dates are written "Nov 10", with the year outside the current one (`components/format.ts`).
- Pages show a button only when the rule allows it (no Approve after the start date, no Mark returned before it), but Convex checks again and the page shows its refusal message. The Admin link appears only for admins, and the admin page shows nothing to users.
- `app/error.tsx` replaces a page whose rendering or query failed, with Try again; on signed-in pages it replaces the header and navigation too, since it wraps their layout; `app/global-error.tsx` replaces the whole document when the root layout fails; `app/not-found.tsx` is the 404 page.
- Forms and confirmations open in a side panel (List a tool, Edit) or a dialog (Remove), from Radix through shadcn/ui: the keyboard focus moves into them, stays inside while they are open, and goes back to the button that opened them; Escape closes them. A save, an approval or a removal that goes through is confirmed by a short message at the corner of the screen (sonner). Cancel is disabled while a save is under way, since the save would still go through.

## Convex functions (as built)

| Module | Public functions | Rules |
|---|---|---|
| `users` | `ensureCurrent`, `current`; internal `setRole` | [RULE-001](rules.md#rule-001), [RULE-002](rules.md#rule-002) |
| `tools` | `create`, `update`, `remove`, `listPublic`, `listAll`, `listMine`, `get` | [RULE-004](rules.md#rule-004) to [RULE-007](rules.md#rule-007) |
| `photos` | the action `upload`, which checks a photo's size, its first bytes and that it carries nothing besides the picture (no EXIF, XMP, IPTC, comment, text or data after the image) before storing it, and `discardUpload`; internal `recordUpload`, and `deleteUnsavedUploads`, run daily at 03:40 UTC | [RULE-006](rules.md#rule-006) |
| `loans` | `request`, `approve`, `decline`, `cancel`, `markReturned`, `listMine`, `listIncoming`, `counts` | [RULE-008](rules.md#rule-008) to [RULE-014](rules.md#rule-014) |
| `admin` | `summary`, `listLenders`, `setTrustedLender`, `listLoans`, `listFailedAutomations`, `retryDelivery`, `listAuditLog` | [RULE-003](rules.md#rule-003), [RULE-018](rules.md#rule-018), [RULE-019](rules.md#rule-019) |
| `seed` | none; internal `run`, for demo data | |
| `outbox` | none; internal `deliver`, `recordAttempt`, `get`, `sweepStuckDeliveries`, run every five minutes by `crons.ts`, and `clearOldRecipients`, run daily at 03:10 UTC | [RULE-016](rules.md#rule-016), [RULE-018](rules.md#rule-018), [RULE-021](rules.md#rule-021) |
| `automation` | none; internal `overdueLoans`, `recordEvent`, called by `http.ts`, and `checkReminders`, run daily at 09:20 UTC by `crons.ts` | [RULE-013](rules.md#rule-013), [RULE-015](rules.md#rule-015), [RULE-017](rules.md#rule-017) |

Shared code lives in `convex/lib/`: `audit.ts` (the only code that writes the audit log, [RULE-019](rules.md#rule-019)), `auth.ts` (who is calling), `dates.ts` (today in UTC, overlap, lent out, overdue, and the checks of a request's dates, which the request form runs too), `loans.ts` (allowed status changes, recording notifications, the request view), `outbox.ts` (scheduling delivery attempts and the retry policy), `model.ts` (the category, condition and status lists, which the UI also imports) and `signing.ts` (signing and checking requests).

Every public function except `tools.listPublic` starts with `requireUser` or `requireAdmin`, or with `requireIdentity` when the session is all it needs (`users.ensureCurrent`, `users.current` and `photos.upload`). `convex/access.test.ts` lists every public function and fails when a new one is missing from it, calls each without a session, and checks that none accepts a `role`.

**What each view returns.** Each query returns only what its page shows ([RULE-005](rules.md#rule-005), and the constraint in AGENTS):

| Query | Returns |
|---|---|
| `tools.listPublic` | Name, category and photo address of each tool that is not lent out. No ID. |
| `tools.listAll` | Each active tool's fields and photo address, the owner's first name and Trusted Lender mark, whether it is the caller's, whether it is free today, whether it is overdue, and its booked date ranges from today on, without the borrowers. It takes a category, a search on the name and "available today only". |
| `tools.get` | One active tool, as `tools.listAll` shows it, for its page. It takes the ID from the page's address as text and gives nothing for one that names no tool or a removed tool. |
| `tools.listMine` | The caller's active tools, with their photo address and the same availability. |
| `loans.listMine` | The caller's requests: tool name, lender's first name, dates, status, overdue, and recent automation activity. |
| `loans.listIncoming` | Requests for the caller's tools: tool name, borrower's first name, dates, status, overdue, recent automation activity, and, for a pending request, whether its tool is overdue (so it can't be approved yet). |
| `admin.listLoans` | Approved (current, overdue included) or returned requests, one kind per call, with both first names. |
| `loans.counts` | Numbers only: how many requests for the caller's tools wait for their answer (counted up to 100), and how many of the caller's loans are overdue. |
| `admin.summary` | Numbers only: how many loans are overdue, how many automations failed (deliveries and n8n runs) and how many deliveries are being retried, each counted up to 100. |
| `admin.listFailedAutomations` | Deliveries to n8n that failed or are being retried (the email's purpose and recipient role, the tool, the dates, the last error, the attempt count), and failed n8n runs (workflow, node, message). No emails. |
| `admin.listLenders` | Everyone who has listed a tool: first name, email, Trusted Lender mark, active listings. The email lets an admin tell apart two people with the same first name. |
| `admin.listAuditLog` | Audit entries, newest first: the action, when, whether an operator or an admin acted, the admin's and the target's first names, and the listing's name for a removal. No emails. |

No view shows another user's email, except to admins in `admin.listLenders`.

**Declared results.** Every public query and mutation declares what it returns with a `returns:` validator, the views field by field in [`convex/lib/views.ts`](../convex/lib/views.ts). Convex checks each result against it, so a field added by mistake, an email or an ID, fails the call instead of reaching the browser. [`convex/access.test.ts`](../convex/access.test.ts) fails if a public function has no `returns:`.

**Pagination.** The eight lists above that grow without bound (all but `admin.listFailedAutomations`, which keeps the latest 50) return one page at a time, with Convex's `paginate`, and each page shows a "Show more" button ([`components/ShowMore.tsx`](../components/ShowMore.tsx)) while more remains; 20 items a page. Convex caps a page at 50 items whatever size the caller asks for (`boundedPage` in [`convex/lib/model.ts`](../convex/lib/model.ts)), so no call, signed out included, can make it read without bound. My requests and Incoming requests take a group (overdue, pending, approved or past) and the page asks for each group separately, overdue first; the admin's loans are two lists, current and returned. Without a group, a request list returns everything, which the tests use. Three things to know:

- Some pages hold fewer items than asked for, because items are left out after reading: lent-out tools on the public list and on All tools with "Available today", users who never listed a tool in `admin.listLenders`, and, in three groups, requests skipped with a filter on the person's index by status: the overdue group skips their current and upcoming loans, the approved group their overdue ones (an overdue loan is an approved one whose end date has passed, [RULE-013](rules.md#rule-013)), and the past group, three statuses that aren't next to each other in the index, their pending requests and approved loans. The filters are in `inGroup`, in `convex/lib/loans.ts`.
- The past group comes newest first within each status, so returned, then declined, then cancelled. The other lists are newest first, except the tool lists, which follow the category index, and a search, which comes best matches first.
- Each item on a page reads a few more documents, and each of those reads stays small: a tool's approved loans are its current and future bookings only (returned loans aren't read), and the booking window keeps those to about four months ([RULE-009](rules.md#rule-009)), a loan's activity is its 3 latest automation events, a lender's active listings are 10 at most ([RULE-020](rules.md#rule-020)), and the rest are single documents by ID. `admin.summary` reads only the overdue loans, through the index on status and end date, as the overdue reminders do; `loans.counts` reads at most 100 pending requests and the caller's current and upcoming loans.

**Today in queries.** Queries read the clock to decide what is lent out or overdue. Convex re-runs a query when its data changes, not when the date does, so a page left open across midnight UTC can show yesterday's availability until something changes or the page reloads.

## Networking between Convex and n8n (verified 2026-10-30)

- Convex calls n8n at `http://localhost:5678`, the port docker-compose publishes. `host.docker.internal` does not resolve inside Convex.
- n8n calls Convex at `http://host.docker.internal:3211`. On Linux, the n8n service needs `extra_hosts: ["host.docker.internal:host-gateway"]`; Docker Desktop provides the name by default. This works because the local Convex backend listens on all interfaces.

## Main flows

**Request notification ([RULE-014](rules.md#rule-014))**

1. As built: a mutation changes a request and, in the same transaction, calls `notify` (`convex/lib/loans.ts`). It inserts an outbox row with only the fields in [RULE-015](rules.md#rule-015), for the recipient [RULE-014](rules.md#rule-014) names, and schedules its delivery ([decision 0005](decisions/0005-outbox-with-retries.md)).
2. As built: the `outbox.deliver` action posts `{ eventId, type, recipientEmail, recipientFirstName, toolName, startDate, endDate, status }` to `N8N_WEBHOOK_URL`, signed with `CONVEX_TO_N8N_SECRET` ([decision 0004](decisions/0004-signed-requests-between-convex-and-n8n.md)). The event ID is the outbox row's ID, the same on every attempt. A network error, no answer within 10 seconds, a redirect (never followed, so the payload can't be resent elsewhere) or a non-2xx answer counts as a failure: `outbox.recordAttempt` stores the error and schedules the next attempt after 10 s, 1 min, 5 min, then 30 min. After the fifth failure the row is `failed`. Each row keeps the ID of its latest attempt's scheduled job. Convex runs a scheduled action at most once, and an action cut short by a restart ends `failed` without calling `recordAttempt`, so every five minutes `outbox.sweepStuckDeliveries` reads the job of each pending row and counts an attempt whose job ended as failed. A job still waiting or running is left alone, so two attempts never overlap.
3. As built: the n8n workflow checks the signature and age and answers 200 at once, then emails the recipient and writes back `{ key: eventId, kind: "notification" }`. From then on the email is n8n's job: if it still fails after its retries, the error workflow reports the run. Convex retries only when n8n can't be reached or refuses the request, so a slow mail server can't make Convex send an event twice.

**Overdue reminders ([RULE-013](rules.md#rule-013), [RULE-017](rules.md#rule-017))**

1. As built: every day at 08:00 UTC (or when started by hand), n8n requests the overdue list from Convex with a signed call.
2. For each loan, it emails the borrower, then writes back `{ key: "reminder:<loanId>:<YYYY-MM-DD>", kind: "reminder", loanId }`. Only sent reminders are written back. An email the mail server refuses doesn't stop the others: once the sent ones are recorded, the run fails on purpose with the unsent loans' IDs, and the error workflow reports it. An unsent reminder isn't recorded, so a rerun that day, or the next day's run, tries again.
3. As built: loans with a reminder recorded under that day's key are left out of the list, so a rerun sends nothing new.
4. As built: n8n doesn't make up a scheduled run it missed, for example while it was down. At 09:20 UTC, `automation.checkReminders` counts the overdue loans still without that day's reminder and, if there are any, records one failure (key `failure:reminders:<day>`), which shows in "Failed automations". With no overdue loan, a missed run harms no one and nothing is recorded.

**Failures ([RULE-018](rules.md#rule-018))**

- As built: when delivery from Convex fails for good, its outbox row is marked `failed` with the last error.
- As built: when an n8n run fails, the error workflow posts `{ key: "failure:<workflow ID>:<execution ID>:<day>", kind: "failure", detail }` to Convex and emails `admin@lendloop.local`. n8n calls it for automatic runs only (webhook, schedule), never for runs started by hand in the editor.
- As built: both show in the admin page's "Failed automations", with deliveries still being retried marked "Retrying".

**Automation activity on each loan (as built)**

Each loan in My requests, Incoming requests and the admin's All loans shows the three latest things n8n reported for it, such as "Overdue reminder sent 2 days ago" or "Approval email sent to the borrower 5 minutes ago". `recentActivity` in `convex/lib/loans.ts` reads `automationEvents` by loan; labels name the recipient's role, never a person.

## n8n workflows (as built)

The JSON in `n8n/workflows` is the source of truth. Each node and credential has a fixed ID, so the error-workflow link and credential references survive import.

| Workflow (ID) | Nodes, in order |
|---|---|
| Request notification (`llRequestNotify1`) | Webhook (raw body kept) → Extract From File (raw body as text) → Crypto HMAC with the "Convex to n8n" credential → Code (constant-time comparison, 5-minute window, parse the verified text) → If valid: Respond 200 → Code (write the email) → Send Email → Code (write-back body) → Crypto HMAC with the "n8n to Convex" credential → HTTP Request to Convex. If not: Respond 401. |
| Overdue reminders (`llOverdueRemind1`) | Schedule (08:00 UTC) → Code (timestamp) → Crypto HMAC → HTTP GET overdue list (one item per loan) → Code (write the reminder) → Send Email, each loan on its own → Code (write-back body) → Crypto HMAC → HTTP Request to Convex. Refused emails: Code (list the unsent loans) → Stop and Error. |
| Error handler (`llErrorHandler01`) | Error Trigger → Code (describe the failure) → Crypto HMAC → HTTP Request to Convex (continues on failure) → Send Email to the admin |

- **Signing in n8n.** The Crypto node (version 2) reads its HMAC secret from a `crypto` credential, so no secret appears in a workflow. It hashes a string, so the webhook's raw body is first turned back into text with Extract From File; the signature then covers the exact bytes Convex sent. A body Extract From File can't read, such as a multipart form, continues without text and gets 401 like a wrong signature, rather than failing the run and alerting the admin for every such request. Outgoing bodies are built as strings, signed, and sent unchanged with the HTTP Request node's raw body option.
- **Credentials.** `n8n/start.sh` builds three credentials at every start: the two signing secrets from the container's environment (read from `.env`), and the Mailpit SMTP settings. n8n encrypts them on import. The script unsets the secrets before starting n8n, and `N8N_BLOCK_ENV_ACCESS_IN_NODE` stays on.
- **Retries.** Every HTTP Request node, and the Send Email nodes of the notification and the error workflow, retry 3 times, 5 seconds apart. A run that still fails goes to the error workflow. The reminder's Send Email node doesn't retry: it sends one email per loan, n8n retries a node as a whole, and a retry would send the reminders already sent again ([RULE-017](rules.md#rule-017)). Its "continue on error" setting sends refused emails to a second output instead.
- **Kept data.** `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none`, and each workflow's settings say the same, so successful runs leave no personal data in n8n ([RULE-015](rules.md#rule-015)). Failed runs are kept for debugging for 3 days (`EXECUTIONS_DATA_MAX_AGE=72`), not n8n's default 14, since they hold the emails and first names the run handled. The error workflow replaces any email address in an error message with `<address>` before reporting it, since a mail server's refusal quotes the recipient; `scripts/check-workflows.test.ts` runs that code on such a message.
- **Check.** `node scripts/check-workflows.ts` checks the JSON for secrets, pinned data, credential references and these settings.

## Data model

| Table | Holds |
|---|---|
| `users` (as built) | `clerkUserId`, `email` (lowercase), `firstName` (optional; from Clerk, with control and direction characters turned into spaces, since it reaches other users' pages and emails), `role` (`user` or `admin`), `trustedLender`. Indexed by Clerk user ID and by email. |
| `tools` (as built) | `ownerId`, `name`, `category`, `condition`, `description`, `photoId` (a file in Convex's storage) when it has a photo, and `removedAt` once removed. Indexed by owner, and by removal and category. A search index on `name`, filtered by removal and category, serves the search on All tools: Convex matches whole words, and the last word as a prefix, so "dri" finds "Cordless drill" as it is typed. |
| `uploads` (as built) | `ownerId` and `storageId`: a photo uploaded and not yet saved with a listing. Saving a listing with it deletes the row, so only the uploader can save it, once; the daily job deletes rows a day old, and their files. Indexed by owner, to count those waiting, and by file. |
| `loans` (as built) | `toolId`, `borrowerId`, `lenderId`, `startDate` and `endDate` (`YYYY-MM-DD`, both included), `status`, `statusChangedAt`. Indexed by tool and status, by borrower and status, by lender and status, by status (the admin's lists, newest first), and by status and end date (the overdue loans). |
| `outbox` (as built) | `loanId`, event `type`, `payload`, `status` (`pending`, `delivered`, `failed`), `attempts`, `nextAttemptAt`, `lastError`, `deliveryJobId` (the latest attempt's scheduled job), and `clearedAt` once the recipient's email and first name are cleared, 30 days on ([RULE-021](rules.md#rule-021)). The row's ID is the event ID. Indexed by loan, by status, and by `clearedAt` then status, so the daily clearing reads only rows not cleared yet. |
| `automationEvents` (as built) | `key` (the idempotency key), `kind` (`notification`, `reminder`, `failure`), `loanId` for notifications and reminders, `detail` for failures. Indexed by key, loan and kind. |
| `auditLog` (as built) | `actorId` (absent when an operator acted), `action` (`listing_removed`, `trusted_lender_marked`, `trusted_lender_unmarked`, `made_admin`, `made_user`, `delivery_retried`), `targetUserId`, and `toolId` for a removal. IDs only: names are looked up when the log is read, so the log copies no personal data. |

`automationEvents` also feeds the activity lines on each loan, such as "Overdue reminder sent 2 days ago".

Convex has no per-table permissions, so "entries are only ever added" ([RULE-019](rules.md#rule-019)) holds by construction: `recordAudit` in `convex/lib/audit.ts` is the only code that writes `auditLog`, it only inserts, and `convex/access.test.ts` checks that no public function takes an audit entry's ID. A log that even an operator with database access couldn't alter would need an external append-only store; the README's production note covers that.

## HTTP endpoints for n8n (as built)

Defined in `convex/http.ts` and served at Convex's HTTP address, which differs from its client address (port 3211 rather than 3210 locally). Both check the signature with `N8N_TO_CONVEX_SECRET` before parsing the body ([RULE-016](rules.md#rule-016)), then call internal functions in `convex/automation.ts`.

| Method and path | Purpose |
|---|---|
| `GET /n8n/overdue-loans` | Overdue loans not yet reminded today: `[{ loanId, borrowerEmail, borrowerFirstName, toolName, endDate }]` ([RULE-015](rules.md#rule-015)) |
| `POST /n8n/automation-events` | A write-back `{ key, kind, loanId?, detail? }`. Answers `{ result: "recorded" }`, or `{ result: "duplicate" }` when the key is already stored ([RULE-017](rules.md#rule-017)) |

A missing, wrong or stale signature gets `401` with no detail; the reason goes to the Convex logs. A malformed write-back, or one that breaks a rule (an unknown event ID, a reminder key that doesn't match its loan), gets `400` with the reason. A fault inside Convex while recording gets `500` and is logged, and a deployment without `N8N_TO_CONVEX_SECRET` answers `503`. `http.ts` checks the write-back's shape itself before calling `recordEvent`, because Convex reports a validator error as an ordinary error, which would look like a fault. Signatures are lowercase hex, so any standard HMAC tool can produce them: `openssl dgst -sha256 -hmac` did in the live check.

## Secrets

| Secret | Kept in |
|---|---|
| Clerk keys | `.env.local` (Next.js); Convex holds only the Clerk issuer address, in its `CLERK_FRONTEND_API_URL` environment variable |
| Convex → n8n signing secret | Convex environment variable `CONVEX_TO_N8N_SECRET`, and an n8n credential |
| n8n → Convex signing secret | Convex environment variable `N8N_TO_CONVEX_SECRET`, and an n8n credential |
| SMTP settings | n8n credential |

None of these are committed. Exported workflows reference credentials by name only.
