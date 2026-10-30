# LendLoop plan

Status on 2026-10-30: planning is done, building has not started.

This file holds what we are building, the decisions taken so far and what still needs checking. It separates decisions (agreed), proposals (may change while building) and unknowns (to verify).

## What we are building

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow each other's tools for a date range, and receive notifications and overdue reminders sent by n8n workflows.

Stack, with the versions current on 2026-10-30. Pin exact versions in `package.json`.

- Next.js 16 (App Router) and TypeScript, with Tailwind CSS and shadcn/ui
- Clerk for sign-in (`@clerk/nextjs` 7)
- Convex for data and backend logic (`convex` 1.48), run as a local deployment
- n8n 2.x, self-hosted with docker-compose, plus Mailpit as the local inbox
- Vitest and `convex-test` for tests

Many tutorials describe older versions. Next.js 16 uses `proxy.ts` where older versions used `middleware.ts`, and n8n 2 blocks environment variables in Code nodes by default.

## Requirements checklist

Public page

- [ ] Name LendLoop and a short tagline
- [ ] Read-only list of available tools from Convex, name and category only, no owner details
- [ ] "Sign in to lend or borrow" button wired to Clerk

Signed-in users

- [ ] List a tool: name, category, condition, short description
- [ ] Edit and delete their own listings
- [ ] Request to borrow a tool for a date range
- [ ] Approve or decline requests on their own tools
- [ ] Mark a loan as returned
- [ ] All tools with availability status, filterable by category
- [ ] "My listings", "My requests" and "Incoming requests" views
- [ ] Nice, minimal layout

Roles, enforced in Convex functions and not only in the UI

- [ ] admin: remove any listing, view all loans, mark a lender as Trusted Lender
- [ ] user: create, edit and delete only their own listings; act only on requests for their own tools or their own borrowing

Automation with n8n

- [ ] Request notification: Convex calls an n8n webhook when a request is created or changes status; n8n notifies the relevant user using only the fields it needs
- [ ] Overdue reminders: a daily n8n workflow fetches overdue loans from a Convex HTTP endpoint, reminds each borrower and writes the reminder status back to Convex
- [ ] Payloads signed (HMAC with a shared secret) and verified on the receiving side, in both directions
- [ ] Secrets in environment variables and n8n credentials, never in code or exported workflow JSON
- [ ] Idempotent write-backs: retries create no duplicate records or reminders
- [ ] Retries and an error workflow, so failed runs are visible and never fail silently
- [ ] Bonus: recent automation activity on each loan, e.g. "Reminder sent 2 days ago"

Deliverables

- [ ] App source code
- [ ] Exported n8n workflow JSON files
- [ ] README: local setup (including n8n with docker-compose), environment variables, architecture, security and data-minimization decisions
- [ ] Short note on what would change to run this in production

## Decisions

### Scope

- Everything in the checklist, plus the bonus, tests and an admin view of failed automations.
- No AI features and no AWS, even though the wider job mentions them.
- Everything runs locally. Whether to add a hosted demo is decided once the local version works.
- Notifications and reminders are real emails sent to Mailpit, a local inbox with a web page at `localhost:8025`.

### Product rules

Listings

- Category and condition come from fixed lists, each with "Other". The description has a length limit. All of this is checked in Convex.
- Owners create, edit and remove their own listings. Admins can remove any listing.
- Removing a listing hides it and keeps its history. Pending requests are cancelled and their borrowers notified. A current loan stays tracked, reminders included, until it is returned.

Requests and loans

- A request needs a start date that is not in the past and an end date on or after the start. Nobody can borrow their own tool, and the dates must not overlap an approved loan of that tool.
- The lender approves or declines. Approval checks for overlaps again. Other pending requests that overlap are declined automatically and their borrowers notified.
- Borrowers can cancel their own request while it is pending, or approved but not started.
- Only the lender marks a loan as returned. A borrower cannot silence reminders by claiming a return.
- A loan is overdue when it is approved, not returned, and its end date is before today. Dates are stored as `YYYY-MM-DD` and "today" is in UTC everywhere.
- Statuses: `pending` → `approved`, `declined` or `cancelled`; `approved` → `returned` or `cancelled` (before the start date).

Notifications

- Whoever did not make the change is notified: a new request goes to the lender; approved or declined goes to the borrower; a borrower's cancellation goes to the lender; a cancellation caused by removing a listing goes to the borrower; returned goes to the borrower.

What each audience sees

- Public page: active tools that are not lent out today, name and category only. The Convex query itself returns only these fields.
- Signed-in users: every active tool with its status, filterable by category, and a Trusted Lender badge where it applies.

Roles

- Two roles, `user` and `admin`. Admins get only the three powers listed in the brief, on top of what every user can do.
- The role and the Trusted Lender flag live in the Convex `users` table, not in the Clerk token, so a change takes effect at once.
- The first admin is set from the command line (`npx convex run`). No page can change a role.
- A user's Convex record is created on their first signed-in visit, so no Clerk webhook is needed. A local Convex can't receive Clerk webhooks.

### Integration

- Every public Convex function checks who is calling, through shared wrappers for user and admin functions. Identity comes from `ctx.auth`, never from an argument.
- Convex → n8n: the change that creates or updates a request also writes a delivery to an outbox table. A scheduled action sends it, retries with growing delays, and after the last attempt marks it failed, where admins can see it.
- n8n → Convex: HTTP endpoints for the overdue list and for write-backs (reminder status, notification status, workflow failures).
- Signing: HMAC-SHA256 over the timestamp and the exact request body, rejected after 5 minutes to stop replays, compared in constant time. Each direction has its own secret.
- Each write-back carries an idempotency key, and Convex refuses a second record with the same key. A reminder's key is the loan plus the day. The overdue list leaves out loans already reminded that day.
- Payloads carry only what the receiver needs: the recipient's email and first name, the tool name, the dates and the status.
- n8n keeps its secrets in credentials (the HMAC secrets and the mail server). Workflow exports must contain no secrets and no pinned test data, and a script checks this.
- n8n is set to prune execution data and not keep data from successful runs, so borrowers' emails don't pile up there.
- Three workflows: request notification, overdue reminders (daily at 08:00 UTC, plus a manual trigger), and an error workflow that records the failure in Convex and emails the admin.
- docker-compose imports the workflows when n8n starts, so a reviewer doesn't have to.

### Project

- The repo stays private until it is ready, then becomes public.
- Commits are authored as David Lonjon. The README has a short "How I used AI" section.
- Work happens on branches and is merged with GitHub's **Rebase and merge**, so `main` keeps every commit in a straight line, which the signing step below needs.

## Proposed data model

May change while building.

- `users`: Clerk ID, first name, email, role, Trusted Lender flag
- `tools`: owner, name, category, condition, description, removed date
- `loans`: tool, borrower, lender, start and end dates, status, status change dates
- `outbox`: event, payload, attempts, next attempt, last error, status
- `automationEvents`: loan, kind (notification, reminder, failure), status, idempotency key, date
- `auditLog`: who did what to which record, for admin actions

## To verify early

1. The local Convex deployment's actions can reach n8n at `localhost:5678`, and n8n in Docker can reach Convex's HTTP endpoints through `host.docker.internal`.
2. What the Clerk token gives Convex. If the email is missing, add it to the token.
3. n8n 2's Crypto node can compute an HMAC with its secret in a credential, and the Webhook node's Raw Body option gives the exact bytes.
4. Importing workflows from the command line keeps their IDs, so the link to the error workflow survives.
5. The error workflow fires only for automatic runs, not manual ones. Confirm this, and document how a reviewer can see it work.

## Build order

1. Set up Next.js, the local Convex deployment and Clerk. Sign-in works, users are created on first visit, and the first admin is set from the command line.
2. Listings and requests with every rule in Convex, with tests.
3. Pages: public, all tools, my listings, my requests, incoming requests, admin.
4. Signing helpers, outbox and HTTP endpoints, with tests.
5. docker-compose with n8n and Mailpit, the three workflows, then export and check the JSON.
6. Bonus: automation activity on each loan, and the admin view of failed automations.
7. Seed script (including an overdue loan, which the request form can't create), README, production note, "How I used AI".
8. End-to-end check of every flow in a browser.

## Before making the repo public

1. Sign every commit on your own machine. The private key never goes into a cloud environment. One-time setup with git 2.34 or later:

   ```bash
   git config --global gpg.format ssh
   git config --global user.signingkey ~/.ssh/id_ed25519.pub
   git config --global commit.gpgsign true
   ```

   On GitHub, go to Settings → SSH and GPG keys → New SSH key and add the same public key with Key type **Signing Key**. `david.lonjon@gmail.com` must be a verified email on the account.

   Then re-sign the whole history and push it. This rewrites commit IDs, which is harmless while the repo is private:

   ```bash
   git checkout main && git pull
   git rebase --root --exec 'git commit --amend --no-edit --no-verify -S'
   git push --force-with-lease origin main
   ```

2. Scan the history for secrets, for example with gitleaks.
3. Make the repo public.
