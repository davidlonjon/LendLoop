# LendLoop — outcome and scope

## Intended outcome

LendLoop is a neighborhood tool-lending board. Neighbors list tools they are willing to lend, ask to borrow each other's tools for a date range, and receive notifications and overdue reminders sent by n8n workflows.

It is a take-home assignment for a full-stack developer role at Fluence. The original brief is archived in [sources](docs/sources/README.md).

## Audience and problem

- **Reviewers at Fluence** read the code and documentation, may run it locally, then go through it with the author in an interview. They evaluate code structure and clarity, security-minded thinking, UX and practicality, integration design, reliability and error handling (n8n), and documentation and reasoning.
- **People in the app** (fictional): neighbors who lend and borrow, and admins who moderate.

The brief is deliberately unrelated to healthcare, but the grading points to what matters with sensitive data: who can see what, who can do what, and what data travels where.

## Included scope

Requirements from the brief:

Public page

- [x] Name LendLoop and a short tagline
- [x] Read-only list of available tools from Convex, name and category only, no owner details ([RULE-005](docs/rules.md#rule-005)). Since 2026-11-02, each tool's photo too, by the owner's choice, knowing it goes beyond the brief ([decision 0009](docs/decisions/0009-ui-redesign.md)), without the hidden details, such as a GPS position, that could show where its owner lives
- [x] "Sign in to lend or borrow" button wired to Clerk

Signed-in users

- [x] List a tool: name, category, condition, short description, and since 2026-11-02 an optional photo ([RULE-006](docs/rules.md#rule-006))
- [x] Edit and delete their own listings ([RULE-004](docs/rules.md#rule-004), [RULE-007](docs/rules.md#rule-007))
- [x] Request to borrow a tool for a date range ([RULE-009](docs/rules.md#rule-009))
- [x] Approve or decline requests on their own tools ([RULE-010](docs/rules.md#rule-010))
- [x] Mark a loan as returned ([RULE-012](docs/rules.md#rule-012))
- [x] All tools with availability status, filterable by category
- [x] "My listings", "My requests" and "Incoming requests" views
- [x] Nice, minimal layout

Roles, enforced in Convex functions and not only in the UI

- [x] admin: remove any listing, view all loans, mark a lender as Trusted Lender ([RULE-003](docs/rules.md#rule-003))
- [x] user: create, edit and delete only their own listings; act only on requests for their own tools or their own borrowing ([RULE-004](docs/rules.md#rule-004))

Automation with n8n

- [x] Request notification: Convex calls an n8n webhook when a request is created or changes status; n8n notifies the relevant user using only the fields it needs ([RULE-014](docs/rules.md#rule-014), [RULE-015](docs/rules.md#rule-015))
- [x] Overdue reminders: a daily n8n workflow fetches overdue loans from a Convex HTTP endpoint, reminds each borrower and writes the reminder status back to Convex ([RULE-013](docs/rules.md#rule-013))
- [x] Payloads signed and verified, in both directions ([RULE-016](docs/rules.md#rule-016))
- [x] Secrets in environment variables and n8n credentials, never in code or exported workflow JSON
- [x] Idempotent write-backs: retries create no duplicate records or reminders ([RULE-017](docs/rules.md#rule-017))
- [x] Retries and an error workflow, so failed runs are visible and never fail silently ([RULE-018](docs/rules.md#rule-018))
- [x] Bonus: recent automation activity on each loan, e.g. "Reminder sent 2 days ago"

Deliverables

- [x] App source code in a GitHub repository
- [x] Exported n8n workflow JSON files
- [x] README: local setup (including n8n with docker-compose), environment variables, architecture, security and data-minimization decisions
- [x] Short note on what would change to run this in production

Added by the owner (2026-10-30)

- [x] Tests for every rule in the [behavior index](docs/behaviors.md)
- [x] An admin view of failed automations
- [x] A seed script with demo data, including an overdue loan (the request form can't create one)
- [ ] A "How I used AI" section in the README

Added by the owner (2026-11-01), after reading the full job posting, which stresses privacy, auditability and AWS

- [x] An audit log of admin actions and role changes, which admins can read ([RULE-019](docs/rules.md#rule-019))
- [x] The production note covers running on AWS, keeping the audit log, and the monitoring tools

## Exclusions and constraints

- The stack is fixed by the brief: Next.js (App Router), Clerk, Convex, n8n and TypeScript.
- No AI features and no AWS, even though the wider job mentions both.
- Everything runs locally ([decision 0001](docs/decisions/0001-run-everything-locally.md)). Whether to add a hosted demo is decided once the local version works.
- Notifications are emails delivered to a local Mailpit inbox ([decision 0002](docs/decisions/0002-email-to-a-local-inbox.md)).
- Every part must be something the author can explain in an interview, so prefer the simplest design that meets a rule.

## Acceptance

- Every checklist item above works in a local run, checked end to end in a browser, with the evidence recorded in [current state](docs/current-state.md).
- Every active rule in the [behavior index](docs/behaviors.md) links to a passing test.
- A reviewer can set the project up from the README alone.
- The repository and the exported workflows contain no secrets.

## Open boundaries

Open questions and things still to verify are listed in [current state](docs/current-state.md#blockers-and-unknowns).
