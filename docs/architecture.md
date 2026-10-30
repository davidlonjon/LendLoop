# Architecture

Status: proposed. Nothing is built yet. Sections move to "as built" as the code lands. Reasons for the main choices are in the [decision records](decisions/README.md), and exact behavior is in [rules](rules.md).

## Stack

These are the versions current on 2026-10-30. Pin exact versions when scaffolding.

- Next.js 16 with TypeScript, Tailwind CSS and shadcn/ui
- `@clerk/nextjs` 7
- `convex` 1.48
- n8n 2.x (Docker image `n8nio/n8n`) and Mailpit
- Vitest with `convex-test` for tests

Many tutorials describe older versions. Next.js 16 uses `proxy.ts` where older versions used `middleware.ts`, and n8n 2 blocks environment variables in Code nodes by default.

## Components

| Part | Job | Runs |
|---|---|---|
| Next.js (App Router) | Pages and forms. No rules of its own: it shows what Convex returns. | `localhost:3000` |
| Clerk | Sign-up and sign-in. Tells Convex who the caller is. | Clerk's cloud (development app) |
| Convex | Database and every rule ([RULE-001](rules.md#rule-001)). Sends events to n8n and serves HTTP endpoints for it. | Local deployment, started by `npx convex dev` |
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
| `users` | Clerk ID, first name, email, role, Trusted Lender flag |
| `tools` | Owner, name, category, condition, description, removal date |
| `loans` | Tool, borrower, lender, start and end dates, status, status change dates |
| `outbox` | Event ID, event type, payload, attempts, next attempt, last error, status |
| `automationEvents` | Loan, kind (notification, reminder, failure), status, idempotency key, date |

`automationEvents` also feeds the "Reminder sent 2 days ago" line on each loan.

## Proposed HTTP endpoints for n8n

All are signed ([RULE-016](rules.md#rule-016)) and served at Convex's HTTP address, which differs from its client address.

| Method and path | Purpose |
|---|---|
| `GET /n8n/overdue-loans` | Overdue loans not yet reminded today, with only the fields in [RULE-015](rules.md#rule-015) |
| `POST /n8n/automation-events` | Write-back of a notification, reminder or failure, with an idempotency key |

## Secrets

| Secret | Kept in |
|---|---|
| Clerk keys | `.env.local` (Next.js); Convex holds only the Clerk issuer address |
| Convex → n8n signing secret | Convex environment variable and an n8n credential |
| n8n → Convex signing secret | Convex environment variable and an n8n credential |
| SMTP settings | n8n credential |

None of these are committed. Exported workflows reference credentials by name only.
