# Architecture

Status: partly built. Identity and users are as built (step 1 of the plan); everything else is proposed. Sections move to "as built" as the code lands. Reasons for the main choices are in the [decision records](decisions/README.md), and exact behavior is in [rules](rules.md).

## Stack

Pinned to exact versions in `package.json` (current on 2026-10-30):

- Next.js 16.4.3 and React 19.3.0, with TypeScript 5.9.3 and Tailwind CSS 4.3.3
- `@clerk/nextjs` 7.9.22
- `convex` 1.48.0
- Vitest 5.0.5 with `convex-test` 0.0.66 for tests

Proposed for later steps: shadcn/ui, n8n 2.x (Docker image `n8nio/n8n`) and Mailpit.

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

## Networking between Convex and n8n (verified 2026-10-30)

- Convex calls n8n at `http://localhost:5678`, the port docker-compose publishes. `host.docker.internal` does not resolve inside Convex.
- n8n calls Convex at `http://host.docker.internal:3211`. On Linux, the n8n service needs `extra_hosts: ["host.docker.internal:host-gateway"]`; Docker Desktop provides the name by default. This works because the local Convex backend listens on all interfaces.

## Main flows

**Request notification ([RULE-014](rules.md#rule-014))**

1. A mutation changes a request and, in the same transaction, inserts an outbox row with the event ([decision 0005](decisions/0005-outbox-with-retries.md)).
2. A scheduled action signs the event ([decision 0004](decisions/0004-signed-requests-between-convex-and-n8n.md)) and posts it to n8n's webhook, retrying with growing delays if it fails.
3. The n8n workflow checks the signature, emails the recipient, and writes the delivery status back to Convex with the event ID as its idempotency key.

**Overdue reminders ([RULE-013](rules.md#rule-013), [RULE-017](rules.md#rule-017))**

1. Every day at 08:00 UTC (or when started by hand), n8n requests the overdue list from Convex with a signed call.
2. For each loan, it emails the borrower, then writes back `reminder:<loanId>:<date>` with the outcome.
3. Loans already reminded that day are not in the list, so a rerun sends nothing new.

**Failures ([RULE-018](rules.md#rule-018))**

- When delivery from Convex fails for good, its outbox row is marked failed.
- When an n8n run fails, the error workflow posts the failure to Convex and emails the admin.
- Both show in the admin view of failed automations.

## Proposed data model

| Table | Holds |
|---|---|
| `users` (as built) | `clerkUserId`, `email` (lowercase), `firstName` (optional), `role` (`user` or `admin`), `trustedLender`. Indexed by Clerk user ID and by email. |
| `tools` | Owner, name, category, condition, description, removal date |
| `loans` | Tool, borrower, lender, start and end dates, status, status change dates |
| `outbox` | Event ID, event type, payload, attempts, next attempt, last error, status |
| `automationEvents` | Loan, kind (notification, reminder, failure), status, idempotency key, date |

`automationEvents` also feeds the "Reminder sent 2 days ago" line on each loan.

## Proposed HTTP endpoints for n8n

All are signed ([RULE-016](rules.md#rule-016)) and served at Convex's HTTP address, which differs from its client address (port 3211 rather than 3210 locally).

| Method and path | Purpose |
|---|---|
| `GET /n8n/overdue-loans` | Overdue loans not yet reminded today, with only the fields in [RULE-015](rules.md#rule-015) |
| `POST /n8n/automation-events` | Write-back of a notification, reminder or failure, with an idempotency key |

## Secrets

| Secret | Kept in |
|---|---|
| Clerk keys | `.env.local` (Next.js); Convex holds only the Clerk issuer address, in its `CLERK_FRONTEND_API_URL` environment variable |
| Convex → n8n signing secret | Convex environment variable and an n8n credential |
| n8n → Convex signing secret | Convex environment variable and an n8n credential |
| SMTP settings | n8n credential |

None of these are committed. Exported workflows reference credentials by name only.
