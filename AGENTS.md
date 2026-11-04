# Working on LendLoop

Read this file, then only the context relevant to the task.

| Task | Read next |
|---|---|
| Outcome and scope | [README](README.md#what-it-does) |
| What was verified, and what wasn't | [Verification](docs/verification.md) |
| Product and access rules | [Rule index](docs/behaviors.md), then [rules](docs/rules.md) and [scenarios](docs/scenarios.md) |
| System design, data model, n8n integration | [Architecture](docs/architecture.md) and [decisions](docs/decisions/README.md) |
| What the brief says exactly | [Sources](docs/sources/README.md) |
| Setup and running | [README](README.md) |
| Docs, branches, commits, publishing | [Workflow](docs/workflow.md) |

Project-specific constraints:

- Every rule is enforced in Convex functions, never only in the UI. The caller's identity comes from `ctx.auth`, never from an argument ([RULE-001](docs/rules.md#rule-001)). A rule change updates [rules](docs/rules.md), [scenarios](docs/scenarios.md), the code and its tests together.
- Share only what the receiver needs: queries and payloads return the fields listed in [RULE-005](docs/rules.md#rule-005) and [RULE-015](docs/rules.md#rule-015), nothing more.
- Never commit secrets: `.env` files, Clerk keys, signing secrets, n8n credentials. Exported n8n workflows contain no secrets and no pinned data.
- The brief in `docs/sources/raw/` is fixed evidence. Don't edit it or its checksum. Report any conflict with it.
- The brief fixes the stack: Next.js (App Router), Clerk, Convex, n8n and TypeScript. No AI features and no AWS ([README](README.md#what-it-does)).
- The owner must be able to explain every part in an interview. Prefer the simplest design that meets a rule.
- Commits: author David Lonjon <david.lonjon@gmail.com>, who answers for every change. How AI was used is disclosed in the README's "How I used AI" ([workflow](docs/workflow.md#branches-commits-and-publishing)).

The current user instructions determine scope and can move the work to its next phase. Distinguish verified facts, accepted decisions, proposals and unknowns. Never turn a suggestion into a requirement. Preserve unrelated work.

Verify documentation changes with `node scripts/check-docs.ts`, and the checker itself with `node --test scripts/check-docs.test.ts`. Verify code changes with `npm test`, `npm run typecheck` and `npm run lint` ([workflow](docs/workflow.md#verification)). Add the application checks to [workflow](docs/workflow.md#verification) as they appear. Update each fact's owner when something meaningful changes, and [verification](docs/verification.md) when what was checked changes. Report what changed, what was actually verified, and the remaining limits.
