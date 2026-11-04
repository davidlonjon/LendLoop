# LendLoop

Borrow what you need. Lend what you don't.

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow each other's tools for a date range, and receive notifications and overdue reminders sent by n8n workflows. It is built with Next.js (App Router), Clerk, Convex and n8n, as a take-home assignment.

## What it does

- **Visitors** see the tools available today, by name, category and photo only, and a button to sign in.
- **Signed-in neighbors** list tools, edit and remove their own, browse all tools with their availability, a search on the name, a category filter and an "Available today" toggle, request a tool for a date range, and approve, decline or mark returned the requests for their own tools. My listings, My requests and Incoming requests gather each side.
- **Admins** also remove any listing, see every loan, mark lenders as Trusted Lender, and see failed automations, with a Retry button on a failed delivery.
- **n8n** emails the other party on every new request and status change, reminds borrowers of overdue loans every morning, and reports any failed run. Each loan shows its recent automation activity, such as "Overdue reminder sent 2 days ago".

Every rule is enforced in Convex, with a stable ID, an example and tests: see the [rule index](docs/behaviors.md).

**Beyond the brief**, I asked for tests for every rule, the admin view of failed automations, a seed script with demo data (including an overdue loan, which the request form can't create), an audit log of admin actions and role changes ([RULE-019](docs/rules.md#rule-019)), and a production note that covers AWS. One departure is deliberate: the public list shows each tool's photo, where the brief says name and category only. Photos lose their hidden details, such as a GPS position that could show where the lender lives ([decision 0009](docs/decisions/0009-ui-redesign.md), [RULE-005](docs/rules.md#rule-005)).

**Constraints.** The brief fixes the stack: Next.js (App Router), Clerk, Convex, n8n and TypeScript. LendLoop adds no AI features and uses nothing from AWS, though the wider job mentions both. Everything runs locally ([decision 0001](docs/decisions/0001-run-everything-locally.md)), and the emails go to a local inbox ([decision 0002](docs/decisions/0002-email-to-a-local-inbox.md)).

> **Status:** built, and checked end to end, most recently on 2026-11-04 from a fresh clone set up with this README alone. What was checked, and what wasn't, is in [verification](docs/verification.md).

## Five-minute tour

For a reviewer who won't run the app: each part of the brief, where to see it, and the rule that enforces it. The brief itself is in [sources](docs/sources/README.md); the [rule index](docs/behaviors.md) gives each rule's wording, an example and its tests. The screenshots come from the seed data, signed in as Alice, a neighbor, and Dana, an admin.

| Part of the brief | Where to see it | Rules |
|---|---|---|
| Create, edit and delete only your own listings | My listings | [RULE-004](docs/rules.md#rule-004), [RULE-006](docs/rules.md#rule-006), [RULE-007](docs/rules.md#rule-007) |
| All tools with availability, filterable by category | All tools: search, the category chips and Available today; each card says Available today, Lent out or Overdue | [RULE-005](docs/rules.md#rule-005), [RULE-009](docs/rules.md#rule-009), [RULE-013](docs/rules.md#rule-013) |
| Request a tool for a date range | The tool's page: a calendar where booked days can't be picked, and Convex checks the dates again | [RULE-009](docs/rules.md#rule-009), [RULE-020](docs/rules.md#rule-020) |
| Approve or decline requests on your own tools, mark a loan returned | Incoming requests | [RULE-008](docs/rules.md#rule-008), [RULE-010](docs/rules.md#rule-010), [RULE-012](docs/rules.md#rule-012) |
| My listings, My requests and Incoming requests | The sidebar (the tab bar on a phone), with the number of requests waiting and a dot for an overdue loan | [RULE-004](docs/rules.md#rule-004), [RULE-011](docs/rules.md#rule-011) |
| Admins: remove any listing, view all loans, mark a Trusted Lender | The Admin page's tabs, and "Remove listing (admin)" on a tool's page; each use is in the audit log | [RULE-003](docs/rules.md#rule-003), [RULE-019](docs/rules.md#rule-019) |
| Access control enforced in Convex, not only in the UI | [`convex/access.test.ts`](convex/access.test.ts) calls every public function without a session and checks it is refused | [RULE-001](docs/rules.md#rule-001), [RULE-002](docs/rules.md#rule-002) |
| Request notification through an n8n webhook, with only the fields it needs | The email in Mailpit; the workflow in [`n8n/workflows`](n8n/workflows) | [RULE-014](docs/rules.md#rule-014), [RULE-015](docs/rules.md#rule-015) |
| Daily overdue reminders, written back to Convex | The n8n canvas below, and "Overdue reminder sent" on the loan | [RULE-013](docs/rules.md#rule-013), [RULE-017](docs/rules.md#rule-017) |
| Signed payloads both ways, secrets out of the code and the exported workflows | [Security and data minimization](#security-and-data-minimization) | [RULE-016](docs/rules.md#rule-016) |
| Idempotent write-backs | A second write-back with the same key changes nothing | [RULE-017](docs/rules.md#rule-017) |
| Retries and an error workflow, no silent failure | The Admin page's counts, and its Automations tab with Retry | [RULE-018](docs/rules.md#rule-018) |
| Bonus: recent automation activity on each loan | "Overdue reminder sent 1 minute ago" on My requests and the Admin page | [RULE-021](docs/rules.md#rule-021) keeps it after 30 days |

**The home page**, signed out, with the tools anyone can see: their name, their category and, once the lender adds one, their photo. The seed tools have no photos, so each shows its category's icon.

![The home page, with the free tools](docs/images/landing.png)

**All tools**, as Alice: the ladder and the wheelbarrow are overdue, so they can't be requested; Alice's own hose has no Request button.

![All tools, with availability badges, the search and the category chips](docs/images/all-tools.png)

**A tool's page**, as Alice: the dates already booked can't be picked, and the request is summed up before it is sent.

![The drill's page, with the calendar and the lender](docs/images/tool-page.png)

**Incoming requests**, as Alice: Dev asks for her garden hose.

![Incoming requests, with Dev's pending request and Approve and Decline](docs/images/incoming-requests.png)

**My requests**, as Alice: her overdue loan comes first, says when it was due and who to return it to, and shows the reminder n8n sent.

![My requests, with the overdue wheelbarrow and its reminder](docs/images/my-requests.png)

**The Admin page**, as Dana: the counts, then tabs for every loan, the lenders with the Trusted Lender mark, the automations with Retry, and the audit log.

![The Admin page](docs/images/admin.png)

**On a phone, in dark mode**: the tab bar replaces the sidebar.

![All tools on a phone, in dark mode](docs/images/phone-dark.png)

**The reminder email**, in Mailpit, the local inbox that catches every email.

![The overdue reminder to Alice in Mailpit](docs/images/mailpit-email.png)

**The overdue reminder workflow** in n8n, after a run: it fetched two overdue loans from Convex, emailed both borrowers and recorded each reminder in Convex, every request signed.

![The overdue reminder workflow on the n8n canvas](docs/images/n8n-overdue-reminders.png)

## Setup

You need Node 22.18 or later, Docker with Compose, and a free Clerk account. Convex runs on your machine and needs no account. You'll use two terminals: one for Convex and the app, which keeps running, and one for the other commands.

**1. Create the Clerk app.** In the [Clerk dashboard](https://dashboard.clerk.com), create a development application with email sign-in, named LendLoop for example. Skip the setup guide Clerk then opens, since LendLoop already includes Clerk. Everything below is under the **Configure** tab:

- Under Sessions → Customize session token, set these claims and save. Convex accepts only tokens whose audience is `convex` (Clerk's Convex integration adds that line for you). LendLoop stores the email and first name on each user's first visit.

  ```json
  {
    "aud": "convex",
    "email": "{{user.primary_email_address}}",
    "given_name": "{{user.first_name}}"
  }
  ```

- Under User & authentication → User model, turn on **First and last name** and **Require first and last name**. Otherwise sign-up never asks for a name, and LendLoop has no first name to greet people with or to put in emails. A name changed later in Clerk reaches LendLoop on the next page load, once Clerk has renewed the session token (within a minute).

- Under API keys, the **Quick copy** block, set to Next.js, shows the two lines for `.env.local`.

**2. Install and configure.**

```bash
npm install
```

With npm 10, this rewrites `package-lock.json` without its `libc` fields; npm 11 leaves it as it is, and what is installed is the same either way. The vulnerabilities it may report are in the development tools: CI checks the app's own dependencies with `npm audit --omit=dev`.

```bash
cp .env.example .env.local
```

Replace its two Clerk lines with the ones from Quick copy.

**3. Start Convex and the app.** In its own terminal:

```bash
npm run dev
```

This runs `npx convex dev`, which runs the backend and pushes the functions in `convex/` after every change, and starts Next.js once the first push succeeds. When asked, choose to start without an account, which runs the backend locally, and confirm. Convex writes the deployment's addresses to `.env.local` and keeps running, but its first push fails until Convex knows the Clerk issuer, which the next step gives it.

**4. Connect Clerk, Convex and n8n.** In your other terminal:

```bash
npm run setup
```

[`scripts/setup.ts`](scripts/setup.ts) gives Convex four variables: Clerk's Frontend API URL, read from your publishable key; the n8n webhook that Convex calls; and two new signing secrets, one for each direction between Convex and n8n. It writes the same two secrets to `.env`, which Docker Compose reads and git ignores, and starts n8n and Mailpit with `docker compose up -d`. A rerun keeps the secrets Convex already has. In the first terminal, Convex then pushes again on its own, prints "Convex functions ready!" and starts the app.

On each start, n8n imports the three workflows from `n8n/workflows`, stores the secrets as n8n credentials, and publishes the workflows ([`n8n/start.sh`](n8n/start.sh)). The first start takes about a minute, while n8n sets up its database, and the editor doesn't load until then. The emails land in Mailpit at <http://localhost:8025>. The n8n editor is at <http://localhost:5678>; it asks you to create a local owner account the first time. Edits made in the editor are replaced at the next start, so to change a workflow, export it into `n8n/workflows`. Both containers restart after a crash or a reboot of Docker, unless you stopped them yourself.

**5. Sign up.** Open <http://localhost:3000> and sign up. Your user record is created on that first visit. With an address containing `+clerk_test`, such as `you+clerk_test@example.com`, Clerk sends no email and accepts the code `424242`.

**6. Make someone an admin.** Roles are granted only from the command line ([RULE-002](docs/rules.md#rule-002)). The person must have signed in once:

```bash
npx convex run users:setRole '{"email": "dana@example.com", "role": "admin"}'
```

Run it again with `"role": "user"` to remove the role. It takes effect on that person's next call.

**7. Add demo data (optional).** Four neighbors with tools and requests in every status, including an overdue loan. Pass your email, once you have signed in, to borrow and lend in the demo yourself:

```bash
npx convex run seed:run '{"you": "you@example.com"}'
```

**Stop and start again.** Ctrl+C in the first terminal stops the app and Convex. `docker compose stop` stops n8n and Mailpit, which otherwise start again with Docker. Everything is kept: next time, run `docker compose start` and `npm run dev`.

**Remove everything.** Once it's stopped, `docker compose down -v` removes the containers and n8n's data. Deleting the folder removes the rest, including the local Convex deployment, which keeps its data, files and variables in `.convex/`. Then delete the Clerk app in its dashboard, with its users.

## Environment variables

| Variable | Read by | Set in |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js (browser) | `.env.local` |
| `CLERK_SECRET_KEY` | Next.js (server) | `.env.local` |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js (browser) | `.env.local`, written by `npx convex dev` (run by `npm run dev`) |
| `CLERK_FRONTEND_API_URL` | Convex, to check session tokens | Convex, by `npm run setup`, from the publishable key |
| `N8N_WEBHOOK_URL` | Convex, to deliver notifications | Convex, by `npm run setup` |
| `CONVEX_TO_N8N_SECRET` | Convex, to sign what it sends to n8n; n8n, to check it | Convex and `.env` (for Docker Compose), by `npm run setup` |
| `N8N_TO_CONVEX_SECRET` | n8n, to sign what it sends to Convex; Convex, to check it | Convex and `.env` (for Docker Compose), by `npm run setup` |
| `E2E_LENDER_EMAIL`, `E2E_BORROWER_EMAIL` | The end-to-end tests: two users of your Clerk instance | the shell, or `.env.local` |

## Architecture

```mermaid
flowchart LR
  Browser -->|pages| Next[Next.js]
  Browser -->|sign-in| Clerk
  Next -->|queries and mutations, with the Clerk token| Convex
  Convex -->|signed webhook| n8n
  n8n -->|signed HTTP calls: overdue list, write-backs| Convex
  n8n -->|SMTP| Mailpit
```

- **Next.js** renders the pages and holds no rules: it shows what Convex returns, and offers only the actions the rules allow.
- **Clerk** signs people in. Its session token, verified by Convex, carries the user ID, email and first name ([decision 0008](docs/decisions/0008-profile-from-session-token-claims.md)).
- **Convex** stores everything and enforces every rule in its functions ([`convex/`](convex)). It runs locally, so it can reach n8n and n8n can reach it ([decision 0001](docs/decisions/0001-run-everything-locally.md)).
- **n8n** runs three workflows, and **Mailpit** catches every email ([decision 0002](docs/decisions/0002-email-to-a-local-inbox.md)).

The data model, functions, pages, endpoints and workflows are described in [architecture](docs/architecture.md), and the reasons for the main choices in the [decision records](docs/decisions/README.md).

## Notifications and n8n

Each new request and each status change records one notification for the other party ([RULE-014](docs/rules.md#rule-014)), and Convex posts it to `N8N_WEBHOOK_URL`, signed ([RULE-016](docs/rules.md#rule-016)). A failed delivery is retried after 10 seconds, 1 minute, 5 minutes and 30 minutes; after the fifth attempt it is marked failed ([RULE-018](docs/rules.md#rule-018)). These settings are `MAX_ATTEMPTS` and `RETRY_DELAYS_MS` in `convex/lib/outbox.ts`. Convex runs each attempt at most once, so an attempt cut short by a crash would leave its notification waiting forever: every five minutes, a sweep (`convex/crons.ts`) counts such an attempt as failed, which schedules the next one.

n8n calls two Convex endpoints at the HTTP actions address (`http://127.0.0.1:3211` locally), each signed with `N8N_TO_CONVEX_SECRET`:

- `GET /n8n/overdue-loans`: overdue loans not reminded yet today.
- `POST /n8n/automation-events`: what n8n did (a notification or reminder sent, or a failed run), with a key that makes retries harmless ([RULE-017](docs/rules.md#rule-017)).

The three workflows in `n8n/workflows`:

| Workflow | Runs | Does |
|---|---|---|
| LendLoop: Request notification | When Convex calls its webhook | Checks the signature and age, answers Convex, emails the recipient, then writes back the event ID |
| LendLoop: Overdue reminders | Daily at 08:00 UTC | Fetches the overdue list, emails each borrower, writes back `reminder:<loanId>:<day>`. If overdue loans still have no reminder at 09:20 UTC, because n8n was down at 08:00 for example, Convex reports it on the Admin page. |
| LendLoop: Error handler | When either of the others fails | Records the failure in Convex and emails `admin@lendloop.local` |

The workflows hold no secrets: they reach them through n8n's encrypted credentials, by ID and name. Where else the secrets are is under [Security](#security-and-data-minimization). Successful runs keep no data.

In the app, each loan shows its recent automation activity, such as "Overdue reminder sent 2 days ago". Admins see failed automations on the Admin page: deliveries to n8n that failed or are being retried, and n8n runs reported by the error workflow. A line at the top counts overdue loans, failed automations and deliveries being retried, and a failed delivery can be retried from its first attempt.

**Seeing it work.** Request a tool: the lender's email appears in Mailpit within seconds. To send reminders without waiting for 08:00, open "LendLoop: Overdue reminders" in the n8n editor and run it; the demo data's overdue loan gets one, and a second run the same day sends nothing new. There are two ways to see failures handled:

- **n8n down.** Run `docker compose stop n8n` and request a tool. The Admin page shows the delivery as "Retrying" with its last error. Start n8n again within about 35 minutes (`docker compose start n8n`) and a retry delivers the email, once.
- **Inbox down.** Run `docker compose stop mailpit` and request a tool. n8n accepts the event, but the email fails after its retries, and the Admin page shows the failed n8n run. That email is not resent later; the failure is the record. Start the inbox again with `docker compose start mailpit`.

Runs started by hand from the n8n editor never call the error handler; that is how n8n works.

Delivery is at least once. If n8n sends an email but every retry of its write-back fails, a rerun that day can send a second reminder ([decision 0006](docs/decisions/0006-idempotency-keys.md)).

## Security and data minimization

**Who can do what.** Every Convex function identifies the caller from the Clerk session, never from an argument, and checks the rule before touching data ([RULE-001](docs/rules.md#rule-001)). Roles live in Convex, not in Clerk metadata a user might edit, and only an operator grants admin, from the command line ([decision 0003](docs/decisions/0003-roles-live-in-convex.md)). A test lists every function the browser can call, checks each refuses a caller without a session, and checks none accepts a role ([`convex/access.test.ts`](convex/access.test.ts)). Admins get three extra powers over other people's data, and still can't act on other people's requests ([RULE-003](docs/rules.md#rule-003)); their other tools, failed automations with Retry and the audit log, change no one's listings or loans.

**Limits against abuse.** Each user, admins included, has at most 10 active listings and at most 10 pending requests; Convex refuses the 11th and says what to do ([RULE-020](docs/rules.md#rule-020)). The limits are constants in [`convex/lib/model.ts`](convex/lib/model.ts). A request starts at most 90 days ahead and lasts at most 30 days ([RULE-009](docs/rules.md#rule-009)), so that a tool's approved loans, which Convex reads on every request, stay a few months' worth; those two are constants in [`convex/lib/dates.ts`](convex/lib/dates.ts).

**Accountability.** Every use of an admin power on someone else (removing their listing, marking or unmarking a Trusted Lender, retrying a failed delivery, which emails someone) and every role change adds an entry to an audit log, which admins read on the Admin page: what was done, by whom, to whom and when. Entries hold IDs rather than copies of names or emails, and are only ever added: one helper writes them, and no function the browser can call takes one ([RULE-019](docs/rules.md#rule-019)).

**What each party sees.**

- The public list returns a tool's name, category and photo, nothing else, not even its ID ([RULE-005](docs/rules.md#rule-005)). The brief asks for name and category only; showing the photo too is the owner's deliberate choice ([decision 0009](docs/decisions/0009-ui-redesign.md)). A photo keeps no hidden details: the form redraws it and sends only the picture's blocks, which drops the EXIF and XMP where phones write the GPS position it was taken at, and Convex refuses any photo, from the form or not, that carries anything besides the picture. So no hidden detail tells where a lender lives; what the picture itself shows is up to the lender.
- Signed-in users see other people by first name only. Emails are shown to nobody but their owner, and to admins in the lender list, to tell apart two neighbors with the same name.
- All tools shows when a tool is booked, not who booked it.
- Activity lines and failure reports name roles ("Approval email sent to the borrower"), not people.

**What travels to n8n.** A notification carries the event ID and type, the recipient's email and first name, the tool name, the dates and the new status; the overdue list carries the loan ID, the borrower's email and first name, the tool name and the end date ([RULE-015](docs/rules.md#rule-015)). n8n keeps no data from successful runs, and the data of failed runs for 3 days. A failure report masks any address a mail server's error quotes.

**How long it is kept.** Convex keeps each notification's record, with the recipient's email and first name, so that it can deliver and retry it. Thirty days after a notification was created, once it is delivered or failed, a daily job clears both, keeping the type, status, tool name and dates that the activity lines and the Admin page read ([RULE-021](docs/rules.md#rule-021)). A listing's photo is deleted when it is replaced or removed, or when the listing is removed ([RULE-006](docs/rules.md#rule-006)). Accounts, listings, loans and the audit log are kept for as long as the app runs.

**The integration.**

- Every request between Convex and n8n carries an HMAC-SHA256 signature over its timestamp and exact body, with one secret per direction. The receiver rejects a missing or wrong signature, or a timestamp more than five minutes off, before acting on the content, and compares signatures in constant time ([RULE-016](docs/rules.md#rule-016), [decision 0004](docs/decisions/0004-signed-requests-between-convex-and-n8n.md)). A rejected request learns nothing about why. Convex logs the reason; n8n keeps no record of the requests it rejects.
- Each write-back carries an idempotency key, so retries create nothing twice ([RULE-017](docs/rules.md#rule-017), [decision 0006](docs/decisions/0006-idempotency-keys.md)).
- Notifications are written in the same transaction as the change they report, then delivered with retries. Every failure shows on the admin page, and a failed n8n run also emails the admin ([RULE-018](docs/rules.md#rule-018), [decision 0005](docs/decisions/0005-outbox-with-retries.md)).

**In the browser.** Every page sends a Content-Security-Policy with a new nonce per request: only scripts that carry it, and the scripts they load, can run, and the browser may connect only to the app, Clerk (with its telemetry), the Convex deployment, and two services that Clerk's helper allows by default and the app doesn't use, Stripe's API and Google Maps. I kept the helper rather than write the policy by hand, so that Clerk keeps its list current: with the nonce and `'strict-dynamic'`, which every current browser supports, those origins can't add a script; they could only receive data from a script already running. No other site can frame the app. Responses also carry `nosniff`, a strict referrer policy and a Permissions-Policy that turns off the camera, microphone, location and payments, and no `X-Powered-By` header (`proxy.ts`, `next.config.ts`).

**Secrets.** Clerk keys live in `.env.local`, the signing secrets in Convex's environment and in `.env` for Docker Compose, and all of these files are ignored by git. In n8n, workflows read them only from encrypted credentials, which they reference by ID, and environment variables are blocked in workflow expressions. `n8n/start.sh` builds the credentials from the container's environment, then unsets the secrets before starting n8n, so the n8n process doesn't have them; the container's configuration still does, as `docker inspect` or a `docker compose exec` shell shows. `node scripts/check-workflows.ts` fails if a workflow holds anything that looks like a secret, or any value from your `.env`. n8n keeps its encryption key in its data volume, readable by its own user only, next to the credentials it encrypts: n8n 2.45.7 writes it there even when given one in `N8N_ENCRYPTION_KEY`, so a copy of the volume can decrypt them. They hold the two signing secrets, which `.env` holds too, and Mailpit's empty login. n8n and Mailpit listen on `127.0.0.1` only.

**Containers.** Both images are pinned by their digest as well as their tag, so a tag moved to other contents isn't pulled, and Dependabot proposes new versions. Both containers run without Linux capabilities, and no process in them can gain privileges. n8n runs as its own user; Mailpit's image runs as root, which without capabilities can do little more than another user.

## Running it in production

What I would change:

- **Hosting.** A production Convex deployment, the Next.js app on Vercel, and n8n on n8n Cloud or self-hosted with Postgres and HTTPS. A real email provider replaces Mailpit by changing the SMTP credential that `n8n/start.sh` builds: the provider's host, TLS (port 465, or STARTTLS required; Mailpit's has neither), and a login from the secret manager. An edit in n8n's editor would be replaced at the next start. Clerk moves to a production instance on the app's domain.
- **On AWS.** The same shape maps onto AWS. The Next.js app on Amplify Hosting, or on Lambda behind CloudFront with OpenNext. n8n on ECS Fargate in private subnets, with its database on RDS Postgres, behind an Application Load Balancer that exposes only the webhook path over HTTPS; the editor stays reachable only through a VPN. Amazon SES replaces Mailpit. The signing secrets and n8n's encryption key live in Secrets Manager, injected into the ECS tasks and rotated there. Convex stays on Convex Cloud, or its open-source backend runs on ECS with RDS Postgres. Clerk stays, since the brief chose it; Cognito would be the AWS-native alternative.
- **Audit.** Copy each audit log entry to an append-only store, such as S3 with Object Lock, so that not even an operator with database access can change past entries, and decide how long entries are kept. CloudTrail records who changed the AWS resources and secrets themselves.
- **Configuration.** The Convex address in the workflows and the admin's email address are written in the workflow JSON today; production would keep one copy per environment, deployed from CI.
- **Network.** HTTPS everywhere, with HSTS, and n8n reachable from the internet only at its webhook path. Rate limits on that path, at the load balancer, and on Convex's two n8n endpoints, with Convex's rate-limiter component, so that a flood of requests, signed or not, can't run up n8n's runs or Convex's function calls. The local Convex backend listens on all interfaces, which is acceptable for development only.
- **Secrets.** A secret manager, and rotation without downtime: accept the old and the new secret during a changeover. n8n gets its secrets as mounted files (Docker secrets) rather than environment variables, so they don't stay in the container's configuration.
- **Data at rest.** Convex states that it encrypts databases, file storage and search indexes at rest with AES-256, and uses TLS in transit ([its security page](https://www.convex.dev/security)). On AWS, RDS and S3 are encrypted at rest with KMS keys. n8n's data moves to Postgres and its encryption key to the secret manager, so a copy of the database alone can't decrypt its credentials, as a copy of today's local volume can.
- **Containers.** Keep each image pinned by digest and each container without privileges, as now, and scan a new image for known vulnerabilities in CI, with Trivy for example, before deploying its digest.
- **Reliability.** Admins can already send a failed delivery again from the Admin page. Delivery is at least once: an attempt that reached n8n but stopped before Convex recorded it is sent again, so the n8n side could also check whether an event was already emailed.
- **Abuse.** Each user already has limits: 10 active listings, 10 pending requests and 10 photos waiting to be saved ([RULE-020](docs/rules.md#rule-020), [RULE-006](docs/rules.md#rule-006)), and a request fits a booking window of 90 days ahead and 30 days a loan ([RULE-009](docs/rules.md#rule-009)). Production would add limits over time, such as requests per hour, and moderation tools beyond removal.
- **Roles.** Today an admin holds every admin power. Production would give each power its own permission and group them into roles, still checked in Convex: a moderator removes listings, support sees loans and retries deliveries, and only a few people see contact details or grant roles. Admins sign in with two factors: Clerk can require it for every user; for admins only, Convex's admin check would refuse a session whose token says no second factor was used ([Clerk's guide](https://clerk.com/docs/guides/secure/force-mfa)). Who holds which role is reviewed regularly, from the role changes in the audit log.
- **Masking and access logs.** Admins see lenders' emails in the lender list today, and nothing records it. Production would mask them (`d•••@example.com`) and reveal one only on request, with a reason, adding an audit entry, so that reading someone's personal data leaves a trace, as changing it does now. Logs and error reports would carry IDs, not emails; n8n's failure reports already mask the addresses they quote. Only a few operators could open the Convex dashboard, which reads every table.
- **Personal data and the law.** Built to GDPR as a common baseline; the UK GDPR and California's CCPA ask for much the same, and health data would add sector laws such as HIPAA in the US:
  - a privacy notice saying what is collected (email, first name, listings, photos, loans), why, and for how long, with a retention period for what is kept for good today: accounts, listings, loans and the audit log (notifications already lose their recipient after 30 days);
  - users can download their data and delete their account. Clerk's webhooks, rather than the sync on each visit, would tell Convex, which deletes or anonymizes the person's records. Audit entries hold IDs, so they can be kept, for a documented reason, without a name or email;
  - data processing agreements with Clerk, Convex, the email provider and n8n's host, data kept in a region chosen for its users, and backups;
  - a breach plan: the regulator is told within 72 hours, and the people affected without undue delay when the risk to them is high.
- **Time.** "Today" is UTC everywhere; a real neighborhood would use its own time zone.
- **Monitoring.** Sentry for errors in the browser and in Convex functions, and Convex's and n8n's logs sent to Datadog or CloudWatch, with alerts on error rates and on failed deliveries. The Content-Security-Policy's violation reports go to Sentry too, so a blocked script shows up. Failures also go to an on-call channel.
- **CI.** CI already runs every check below on each pull request, and scans the history for secrets. Production would add the browser checks, run with Clerk's testing tokens, and deploy from CI once they pass.

## How I used AI

The brief allows LLMs, and I used Claude Code, Anthropic's coding agent, for the whole build. It wrote all of the code, the tests, the n8n workflows, the checks and these documents; I didn't write or edit code by hand.

- **What I did:** I set the scope and the constraints the agent works under ([AGENTS.md](AGENTS.md)), and made the decisions it brought back to me: how the gaps in the brief are settled ([decision 0007](docs/decisions/0007-rules-for-gaps-in-the-brief.md)), such as whether an overdue tool still counts as lent out; what to add beyond the brief, such as the audit log; and the redesign's direction, photos included ([decision 0009](docs/decisions/0009-ui-redesign.md)). I tested the app by hand, asked for the security review and the simplification pass, and set the app up from a fresh clone with this README alone, as a reviewer would.
- **What the agent did:** besides writing everything, it ran the tests, planted faults to confirm the tests catch them, drove the app in a headless browser as four test users, tested the n8n integration live with Mailpit, and recorded what it verified and what it didn't ([verification](docs/verification.md)).
- **Commits:** they're under my name because I answer for them. They don't mark the agent's work, since it wrote all of it.

## Checks

```bash
npm test
```

```bash
npm run format:check && npm run lint && npm run typecheck && npm run build
```

```bash
node scripts/check-docs.ts && node scripts/check-workflows.ts && node scripts/check-characters.ts
```

End-to-end tests, in Chromium, and the photo flow in WebKit too, Safari's engine, which draws photos differently, against the running app (`npm run dev`, with the seed data). They need the Clerk keys, as the app does, and two users of your Clerk instance, such as `lender+clerk_test@example.com` and `borrower+clerk_test@example.com` added in the Clerk dashboard; Clerk's testing helpers sign them in by email, with no password or code. Without the keys or the users, they skip and say why. The first time, install Playwright's Chromium and WebKit:

```bash
npx playwright install chromium webkit
```

```bash
E2E_LENDER_EMAIL=lender+clerk_test@example.com E2E_BORROWER_EMAIL=borrower+clerk_test@example.com npm run test:e2e
```

One test checks the signed-out home page; another has a lender list a tool, a borrower request it from today, the lender approve it and mark it returned while the borrower sees each status, and the lender remove the listing at the end; the third has the lender add a photo, which Convex refuses when its bytes aren't an image, see it on the listing and the tool's page, then remove it. CI doesn't run them.

The tests run the Convex functions in memory with `convex-test`. `check-docs` checks that links between the documents work and that the archived brief is unchanged. `check-workflows` checks that the exported workflows hold no secrets (including any value from your `.env`) and no pinned data, and that they keep no data from successful runs. `check-characters` checks that no file holds invisible control or text-direction characters, which could make code read differently from what it does. CI runs them all on every pull request, with test coverage, unused-code and dependency checks and a secret scan, and Git hooks format and lint what you commit. See [workflow](docs/workflow.md#verification).

## Where to look

- What it does, including beyond the brief: [What it does](#what-it-does)
- The rules it enforces, each with an example and its tests: [rule index](docs/behaviors.md)
- How it fits together: [architecture](docs/architecture.md) and the [decision records](docs/decisions/README.md)
- What was verified, and what wasn't: [verification](docs/verification.md)
- The original brief: [sources](docs/sources/README.md)
