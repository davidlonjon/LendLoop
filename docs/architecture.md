# Architecture

Status: partly built. Identity, listings, requests, the pages and Convex's side of the n8n integration are as built (steps 1 to 4 of the plan); the n8n workflows are proposed. Sections move to "as built" as the code lands. Reasons for the main choices are in the [decision records](decisions/README.md), and exact behavior is in [rules](rules.md).

## Stack

Pinned to exact versions in `package.json` (current on 2026-10-30):

- Next.js 16.4.3 and React 19.3.0, with TypeScript 5.9.3 and Tailwind CSS 4.3.3
- `@clerk/nextjs` 7.9.22
- `convex` 1.48.0
- Vitest 5.0.5 with `convex-test` 0.0.66 for tests

Proposed for later steps: n8n 2.x (Docker image `n8nio/n8n`) and Mailpit. shadcn/ui was considered for the pages and not used: they need a handful of small components, written with Tailwind in `components/ui.tsx`.

Many tutorials describe older versions. Next.js 16 uses `proxy.ts` where older versions used `middleware.ts`, and n8n 2 blocks environment variables in Code nodes by default. The Next.js docs for the installed version ship in `node_modules/next/dist/docs/`.

## Components

| Part | Job | Runs |
|---|---|---|
| Next.js (App Router) | Pages and forms. No rules of its own: it shows what Convex returns. | `localhost:3000` |
| Clerk | Sign-up and sign-in. Tells Convex who the caller is. | Clerk's cloud (development app) |
| Convex | Database and every rule ([RULE-001](rules.md#rule-001)). Sends events to n8n and serves HTTP endpoints for it. | Local deployment started by `npx convex dev`, with no Convex account: client API on port 3210, HTTP actions on port 3211 |
| n8n | Three workflows: request notifications, daily overdue reminders, error handling. docker-compose imports them from the repository when n8n starts. | docker-compose, `localhost:5678` |
| Mailpit | Local inbox that receives every email. | docker-compose, `localhost:8025` |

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

`proxy.ts` runs Clerk's middleware so pages know who is signed in. It enforces nothing: every rule is in Convex.

## Pages (as built)

| Path | Page | Calls |
|---|---|---|
| `/` | Name, tagline, sign-in button, and the tools available today | `tools.listPublic` |
| `/tools` | All tools with availability and a category filter; request form; Remove for admins | `tools.listAll`, `loans.request`, `tools.remove` |
| `/listings` | My listings: list, edit and remove tools | `tools.listMine`, `tools.create`, `tools.update`, `tools.remove` |
| `/requests` | My requests, grouped by status, with Cancel when allowed | `loans.listMine`, `loans.cancel` |
| `/incoming` | Incoming requests: Approve, Decline, Mark returned | `loans.listIncoming`, `loans.approve`, `loans.decline`, `loans.markReturned` |
| `/admin` | Lenders with the Trusted Lender mark, and all loans | `admin.listLenders`, `admin.setTrustedLender`, `admin.listLoans` |

- The signed-in pages live in the `app/(signed-in)` route group. `proxy.ts` sends signed-out visitors to Clerk's sign-in page, and `SignedInGate` renders a page only once Convex has the Clerk token and the user's record exists, so its queries don't fail while a first visit is being set up.
- Pages show a button only when the rule allows it (no Approve after the start date, no Mark returned before it), but Convex checks again and the page shows its refusal message. The Admin link appears only for admins, and the admin page shows nothing to users.
- `app/(signed-in)/error.tsx` catches a failed query and offers to try again.

## Convex functions (as built)

| Module | Public functions | Rules |
|---|---|---|
| `users` | `ensureCurrent`, `current`; internal `setRole` | [RULE-001](rules.md#rule-001), [RULE-002](rules.md#rule-002) |
| `tools` | `create`, `update`, `remove`, `listPublic`, `listAll`, `listMine` | [RULE-004](rules.md#rule-004) to [RULE-007](rules.md#rule-007) |
| `loans` | `request`, `approve`, `decline`, `cancel`, `markReturned`, `listMine`, `listIncoming` | [RULE-008](rules.md#rule-008) to [RULE-014](rules.md#rule-014) |
| `admin` | `listLenders`, `setTrustedLender`, `listLoans` | [RULE-003](rules.md#rule-003) |
| `outbox` | none; internal `deliver`, `recordAttempt`, `get` | [RULE-016](rules.md#rule-016), [RULE-018](rules.md#rule-018) |
| `automation` | none; internal `overdueLoans`, `recordEvent`, called by `http.ts` | [RULE-013](rules.md#rule-013), [RULE-015](rules.md#rule-015), [RULE-017](rules.md#rule-017) |

Shared code lives in `convex/lib/`: `auth.ts` (who is calling), `dates.ts` (today in UTC, overlap, lent out, overdue), `loans.ts` (allowed status changes, recording notifications, the request view), `model.ts` (the category, condition and status lists, which the UI also imports) and `signing.ts` (signing and checking requests).

Every public function except `tools.listPublic` starts with `requireUser` or `requireAdmin`. `convex/access.test.ts` lists every public function and fails when a new one is missing from it, calls each without a session, and checks that none accepts a `role`.

**What each view returns.** Each query returns only what its page shows ([RULE-005](rules.md#rule-005), and the constraint in AGENTS):

| Query | Returns |
|---|---|
| `tools.listPublic` | Name and category of each tool that is not lent out. No ID. |
| `tools.listAll` | Each active tool's fields, the owner's first name and Trusted Lender mark, whether it is the caller's, whether it is free today, and its booked date ranges, without the borrowers. |
| `tools.listMine` | The caller's active tools, with the same availability. |
| `loans.listMine` | The caller's requests: tool name, lender's first name, dates, status, overdue. |
| `loans.listIncoming` | Requests for the caller's tools: tool name, borrower's first name, dates, status, overdue. |
| `admin.listLoans` | Approved and returned requests, with both first names. |
| `admin.listLenders` | Everyone who has listed a tool: first name, email, Trusted Lender mark, active listings. The email lets an admin tell apart two people with the same first name. |

No view shows another user's email, except to admins in `admin.listLenders`.

**Today in queries.** Queries read the clock to decide what is lent out or overdue. Convex re-runs a query when its data changes, not when the date does, so a page left open across midnight UTC can show yesterday's availability until something changes or the page reloads.

## Networking between Convex and n8n (verified 2026-10-30)

- Convex calls n8n at `http://localhost:5678`, the port docker-compose publishes. `host.docker.internal` does not resolve inside Convex.
- n8n calls Convex at `http://host.docker.internal:3211`. On Linux, the n8n service needs `extra_hosts: ["host.docker.internal:host-gateway"]`; Docker Desktop provides the name by default. This works because the local Convex backend listens on all interfaces.

## Main flows

**Request notification ([RULE-014](rules.md#rule-014))**

1. As built: a mutation changes a request and, in the same transaction, calls `notify` (`convex/lib/loans.ts`). It inserts an outbox row with only the fields in [RULE-015](rules.md#rule-015), for the recipient [RULE-014](rules.md#rule-014) names, and schedules its delivery ([decision 0005](decisions/0005-outbox-with-retries.md)).
2. As built: the `outbox.deliver` action posts `{ eventId, type, recipientEmail, recipientFirstName, toolName, startDate, endDate, status }` to `N8N_WEBHOOK_URL`, signed with `CONVEX_TO_N8N_SECRET` ([decision 0004](decisions/0004-signed-requests-between-convex-and-n8n.md)). The event ID is the outbox row's ID, the same on every attempt. A network error, a timeout after 10 seconds or a non-2xx answer counts as a failure: `outbox.recordAttempt` stores the error and schedules the next attempt after 10 s, 1 min, 5 min, then 30 min. After the fifth failure the row is `failed`.
3. Proposed: the n8n workflow checks the signature, emails the recipient, and writes back `{ key: eventId, kind: "notification" }`.

**Overdue reminders ([RULE-013](rules.md#rule-013), [RULE-017](rules.md#rule-017))**

1. Every day at 08:00 UTC (or when started by hand), n8n requests the overdue list from Convex with a signed call. The endpoint is built; the workflow is proposed.
2. For each loan, it emails the borrower, then writes back `{ key: "reminder:<loanId>:<YYYY-MM-DD>", kind: "reminder", loanId }`. Only sent reminders are written back; a failed email fails the run, which the error workflow reports.
3. As built: loans with a reminder recorded under that day's key are left out of the list, so a rerun sends nothing new.

**Failures ([RULE-018](rules.md#rule-018))**

- As built: when delivery from Convex fails for good, its outbox row is marked `failed` with the last error.
- When an n8n run fails, the error workflow posts `{ key: "failure:<execution ID>", kind: "failure", detail }` to Convex (the endpoint is built) and emails the admin.
- Both will show in the admin view of failed automations (step 6).

## Data model

| Table | Holds |
|---|---|
| `users` (as built) | `clerkUserId`, `email` (lowercase), `firstName` (optional), `role` (`user` or `admin`), `trustedLender`. Indexed by Clerk user ID and by email. |
| `tools` (as built) | `ownerId`, `name`, `category`, `condition`, `description`, and `removedAt` once removed. Indexed by owner, and by removal and category. |
| `loans` (as built) | `toolId`, `borrowerId`, `lenderId`, `startDate` and `endDate` (`YYYY-MM-DD`, both included), `status`, `statusChangedAt`. Indexed by tool and status, borrower, lender, and status. |
| `outbox` (as built) | `loanId`, event `type`, `payload`, `status` (`pending`, `delivered`, `failed`), `attempts`, `nextAttemptAt`, `lastError`. The row's ID is the event ID. |
| `automationEvents` (as built) | `key` (the idempotency key), `kind` (`notification`, `reminder`, `failure`), `loanId` for notifications and reminders, `detail` for failures. Indexed by key, loan and kind. |

`automationEvents` also feeds the "Reminder sent 2 days ago" line on each loan.

## HTTP endpoints for n8n (as built)

Defined in `convex/http.ts` and served at Convex's HTTP address, which differs from its client address (port 3211 rather than 3210 locally). Both check the signature with `N8N_TO_CONVEX_SECRET` before reading the body ([RULE-016](rules.md#rule-016)), then call internal functions in `convex/automation.ts`.

| Method and path | Purpose |
|---|---|
| `GET /n8n/overdue-loans` | Overdue loans not yet reminded today: `[{ loanId, borrowerEmail, borrowerFirstName, toolName, endDate }]` ([RULE-015](rules.md#rule-015)) |
| `POST /n8n/automation-events` | A write-back `{ key, kind, loanId?, detail? }`. Answers `{ result: "recorded" }`, or `{ result: "duplicate" }` when the key is already stored ([RULE-017](rules.md#rule-017)) |

A missing, wrong or stale signature gets `401` with no detail; the reason goes to the Convex logs. A malformed write-back gets `400`, and a deployment without `N8N_TO_CONVEX_SECRET` answers `503`. Signatures are lowercase hex, so any standard HMAC tool can produce them: `openssl dgst -sha256 -hmac` did in the live check.

## Secrets

| Secret | Kept in |
|---|---|
| Clerk keys | `.env.local` (Next.js); Convex holds only the Clerk issuer address, in its `CLERK_FRONTEND_API_URL` environment variable |
| Convex → n8n signing secret | Convex environment variable `CONVEX_TO_N8N_SECRET`, and an n8n credential |
| n8n → Convex signing secret | Convex environment variable `N8N_TO_CONVEX_SECRET`, and an n8n credential |
| SMTP settings | n8n credential |

None of these are committed. Exported workflows reference credentials by name only.
