# LendLoop

Borrow what you need. Lend what you don't.

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow each other's tools for a date range, and receive notifications and overdue reminders sent by n8n workflows. It is built with Next.js (App Router), Clerk, Convex and n8n, as a take-home assignment.

> **Status:** steps 1 to 5 of 8 are built: sign-in with Clerk, listings, requests and loans enforced in Convex, the pages, and the n8n integration (signed requests both ways, delivery with retries, three workflows, emails to a local inbox). The final README and the end-to-end check come next. See [current state](docs/current-state.md).

## Where to look

- What it must do: [SPEC](SPEC.md)
- The rules it enforces, each with an example and, once built, its test: [rule index](docs/behaviors.md)
- How it fits together: [architecture](docs/architecture.md) and the [decision records](docs/decisions/README.md)
- The original brief: [sources](docs/sources/README.md)

## Setup

You need Node 22.18 or later, Docker with Compose, and a free Clerk account. Convex runs on your machine and needs no account.

**1. Create the Clerk app.** In the [Clerk dashboard](https://dashboard.clerk.com), create a development application with email sign-in, then:

- Under Sessions → Customize session token, set these claims and save. Convex accepts only tokens whose audience is `convex` (Clerk's Convex integration adds that line for you). LendLoop stores the email and first name on each user's first visit.

  ```json
  {
    "aud": "convex",
    "email": "{{user.primary_email_address}}",
    "given_name": "{{user.first_name}}"
  }
  ```

- From API keys, note the publishable key, the secret key and the Frontend API URL.

**2. Install and configure.**

```bash
npm install
```

```bash
cp .env.example .env.local
```

Put the two Clerk keys in `.env.local`.

**3. Start Convex.** In its own terminal:

```bash
npx convex dev
```

When asked, choose to start without an account, which runs the backend locally. It writes the deployment's addresses to `.env.local` and keeps running. Its first push fails until Convex knows the Clerk issuer, so in another terminal:

```bash
npx convex env set CLERK_FRONTEND_API_URL https://your-app.clerk.accounts.dev
```

Then give Convex what it needs to talk to n8n: one signing secret for each direction, and the webhook it calls.

```bash
npx convex env set CONVEX_TO_N8N_SECRET "$(openssl rand -hex 32)"
```

```bash
npx convex env set N8N_TO_CONVEX_SECRET "$(openssl rand -hex 32)"
```

```bash
npx convex env set N8N_WEBHOOK_URL http://localhost:5678/webhook/lendloop-notification
```

**4. Start n8n and Mailpit.** n8n needs the same two secrets. Copy them from Convex into `.env`, which Docker Compose reads and git ignores:

```bash
{ echo "CONVEX_TO_N8N_SECRET=$(npx convex env get CONVEX_TO_N8N_SECRET)"; echo "N8N_TO_CONVEX_SECRET=$(npx convex env get N8N_TO_CONVEX_SECRET)"; } > .env
```

```bash
docker compose up -d
```

On each start, n8n imports the three workflows from `n8n/workflows`, stores the secrets as n8n credentials, and publishes the workflows ([`n8n/start.sh`](n8n/start.sh)). The emails land in Mailpit at <http://localhost:8025>. The n8n editor is at <http://localhost:5678>; it asks you to create a local owner account the first time. Edits made in the editor are replaced at the next start, so to change a workflow, export it into `n8n/workflows`.

**5. Start the app.**

```bash
npm run dev
```

Open <http://localhost:3000> and sign in. Your user record is created on that first visit.

**6. Make someone an admin.** Roles are granted only from the command line ([RULE-002](docs/rules.md#rule-002)). The person must have signed in once:

```bash
npx convex run users:setRole '{"email": "dana@example.com", "role": "admin"}'
```

Run it again with `"role": "user"` to remove the role. It takes effect on that person's next call.

**7. Add demo data (optional).** Four neighbors with tools and requests in every status, including an overdue loan. Pass your email, once you have signed in, to borrow and lend in the demo yourself:

```bash
npx convex run seed:run '{"you": "you@example.com"}'
```

## Environment variables

| Variable | Read by | Set in |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js (browser) | `.env.local` |
| `CLERK_SECRET_KEY` | Next.js (server) | `.env.local` |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js (browser) | `.env.local`, written by `npx convex dev` |
| `CLERK_FRONTEND_API_URL` | Convex, to check session tokens | `npx convex env set` |
| `N8N_WEBHOOK_URL` | Convex, to deliver notifications | `npx convex env set` |
| `CONVEX_TO_N8N_SECRET` | Convex, to sign what it sends to n8n; n8n, to check it | `npx convex env set`, and `.env` for Docker Compose |
| `N8N_TO_CONVEX_SECRET` | n8n, to sign what it sends to Convex; Convex, to check it | `npx convex env set`, and `.env` for Docker Compose |

## Notifications and n8n

Each new request and each status change records one notification for the other party ([RULE-014](docs/rules.md#rule-014)), and Convex posts it to `N8N_WEBHOOK_URL`, signed ([RULE-016](docs/rules.md#rule-016)). A failed delivery is retried after 10 seconds, 1 minute, 5 minutes and 30 minutes; after the fifth attempt it is marked failed ([RULE-018](docs/rules.md#rule-018)). These settings are `MAX_ATTEMPTS` and `RETRY_DELAYS_MS` in `convex/outbox.ts`.

n8n calls two Convex endpoints at the HTTP actions address (`http://127.0.0.1:3211` locally), each signed with `N8N_TO_CONVEX_SECRET`:

- `GET /n8n/overdue-loans`: overdue loans not reminded yet today.
- `POST /n8n/automation-events`: what n8n did (a notification or reminder sent, or a failed run), with a key that makes retries harmless ([RULE-017](docs/rules.md#rule-017)).

The three workflows in `n8n/workflows`:

| Workflow | Runs | Does |
|---|---|---|
| LendLoop: Request notification | When Convex calls its webhook | Checks the signature and age, emails the recipient, answers Convex, then writes back the event ID |
| LendLoop: Overdue reminders | Daily at 08:00 UTC | Fetches the overdue list, emails each borrower, writes back `reminder:<loanId>:<day>` |
| LendLoop: Error handler | When either of the others fails | Records the failure in Convex and emails `admin@lendloop.local` |

Secrets live only in n8n's credential store; the workflows reference credentials by ID and name. Successful runs keep no data.

In the app, each loan shows its recent automation activity, such as "Overdue reminder sent 2 days ago". Admins see failed automations on the Admin page: deliveries to n8n that failed or are being retried, and n8n runs reported by the error workflow.

**Seeing it work.** Request a tool: the lender's email appears in Mailpit within seconds. To send reminders without waiting for 08:00, open "LendLoop: Overdue reminders" in the n8n editor and run it; the demo data's overdue loan gets one, and a second run the same day sends nothing new. To see a failure, stop the inbox with `docker compose stop mailpit` and request a tool: each n8n run fails, the error handler records it, and the Admin page lists the failed runs and the delivery as "Retrying". Start the inbox again within about 35 minutes (`docker compose start mailpit`) and a retry delivers the email. Runs started by hand from the editor never call the error handler; that is how n8n works.

Delivery is at least once. If n8n sends an email but every retry of its write-back fails, a rerun that day can send a second reminder ([decision 0006](docs/decisions/0006-idempotency-keys.md)).

## Checks

```bash
npm test
```

```bash
npm run typecheck && npm run lint && npm run build
```

```bash
node scripts/check-docs.ts
```

```bash
node scripts/check-workflows.ts
```

The tests run the Convex functions in memory with `convex-test`. `check-docs` checks that links between the documents work and that the archived brief is unchanged. `check-workflows` checks that the exported workflows hold no secrets (including any value from your `.env`) and no pinned data, and that they keep no data from successful runs. See [workflow](docs/workflow.md#verification).
