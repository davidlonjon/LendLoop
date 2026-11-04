# Verification

What was checked, what wasn't, and what to know when running LendLoop locally. During the build, every check was recorded step by step in `docs/current-state.md`, against a requirements checklist in `SPEC.md`. Before submitting, both were condensed into this page and the README. The git history keeps them: `git show 9528d0f:docs/current-state.md`.

## How it was checked

- **Tests for every rule.** Each rule in the [index](behaviors.md) links to its tests. `npm test` runs the Convex functions in memory (127 tests on 2026-11-04), with coverage thresholds, and [`convex/access.test.ts`](../convex/access.test.ts) calls every public function without a session. Tests for a new rule were written to fail first, and faults were planted in the code to confirm the tests catch them.
- **Every check on every push.** CI runs the type checks, lint, formatting, unused code, the build, the dependency audit, and the three checkers and their tests, on Node 22.18 and 26, and scans the whole history for secrets ([workflow](workflow.md#verification)).
- **End-to-end tests.** `npm run test:e2e` runs three tests in Chromium, and the photo flow in WebKit too, against the running app. They last passed on 2026-11-03. CI doesn't run them.
- **In a browser.** Every page, signed out, as a neighbor and as an admin, at 1280 and 390 px wide, in light and dark: its heading, no error text, no sideways scrolling and no console errors. On 2026-11-02, axe-core found no violations in 45 states, and Lighthouse scored accessibility 100 on 28 runs.
- **n8n, live.** n8n refused unsigned, forged and 10-minute-old requests with 401, and accepted a signed body with odd formatting and accented letters. Convex refused an unsigned call from n8n's container with 401. With n8n down, Convex kept retrying, and the emails went out once it was back. With the Convex backend killed during a delivery, the five-minute sweep counted the attempt as failed after the restart, and the retry delivered the email. With Mailpit stopped, the error workflow recorded the failure, which the Admin page showed. The reminder workflow, given an every-minute schedule for the test, sent one reminder per overdue loan, then nothing on its next run.
- **A security review** on 2026-11-03, against OWASP's practices, secure storage, encryption and secrets, found nothing of high severity. Its fixes are in that day's commits. Its medium finding, that a tool could hold approved loans without limit, is closed by the booking window ([RULE-009](rules.md#rule-009)).
- **Fresh setups from the README alone,** each from a new clone with an empty n8n: on 2026-11-02, then twice on 2026-11-04 by the owner with a new Clerk app, the second time with `npm run dev` and `npm run setup`. Each ended with a request made in the app reaching Mailpit through n8n.

## Not verified

- Safari and Firefox as browsers, a screen reader, and a real phone. Phone width was checked in Chromium at 390 px, and the photo form's redraw in Playwright's WebKit and Firefox engines.
- The scheduled runs firing on their own: n8n's daily reminders at 08:00 UTC, which ran from the editor and on the every-minute schedule, and Convex's daily jobs, which were run by hand. [RULE-021](rules.md#rule-021)'s clearing of 30-day-old notifications is tested in memory only, since `npx convex import` gives each imported row a new creation time.
- The error workflow for a run started by hand in the editor, which n8n treats apart, and its masking of an address that a mail server refuses: Mailpit accepts every address, so the masking was tested by running the workflow's code.
- Lighthouse's best practices, at 77: what holds them there is Clerk's development instance, such as its cookies on `clerk.accounts.dev`, which only a production instance on the app's own domain would change.
- Anything hosted. LendLoop runs locally only ([decision 0001](decisions/0001-run-everything-locally.md)), and the README's production note is a plan.

## Known quirks of the local setup

- n8n doesn't make up a scheduled run it missed, for example while the computer slept. To see the reminders, run the "LendLoop: Overdue reminders" workflow from the n8n editor.
- Stopping Mailpit empties its inbox: it keeps emails only while it runs. After the computer sleeps, an open Mailpit tab may need a reload to show new emails.
- Clerk asks for an email code when someone signs in on a new device. Addresses containing `+clerk_test` accept `424242`.
- `next dev` reads `.env` as well as `.env.local`, so the Next.js server receives the two n8n signing secrets, which it doesn't use. They don't reach the browser, having no `NEXT_PUBLIC_` prefix.
- On Node 26, `npx convex` prints an `ExperimentalWarning` about `localStorage`. It's harmless.
- npm 10 rewrites `package-lock.json` without the `libc` fields that npm 11 writes. Install with npm 11 (`npx npm@11 install`) to leave it unchanged.
- The local Convex backend listens on all interfaces, so on a shared network other machines can reach its public functions. That's acceptable for development only, as the README's production note says.

## Ideas, not planned

- Notification emails could link to the request they're about. One-click approval from the email would act without a signed-in session, which [RULE-001](rules.md#rule-001) rules out unless it's designed for, for example with signed single-use links.
- Docker Compose could read the secrets from a file of its own (`docker compose --env-file`), so that `next dev` no longer receives them.
