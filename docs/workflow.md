# Document ownership and workflow

## Ownership

| Information | Authoritative home |
|---|---|
| Intended outcome, scope, acceptance | [SPEC](../SPEC.md) |
| Delivered work, active objective, blockers, next action, evidence | [Current state](current-state.md) |
| How agents enter the project | [AGENTS](../AGENTS.md) |
| Exact product and access rules | [Rules](rules.md), with examples in [scenarios](scenarios.md) and tests listed in the [index](behaviors.md) |
| System design, data model, endpoints | [Architecture](architecture.md) |
| Reasons for durable choices | [Decision records](decisions/README.md) |
| The original brief | [Sources](sources/README.md) |
| Setup and running, for reviewers | [README](../README.md) |
| Maintenance, branches, commits, publishing | This document |

Each fact has one home, and other documents link to it. If two documents disagree, settle it from the owner's intent and the evidence, then update both. A rule change updates the rule, its example, the code and its tests together.

This structure is adapted from the author's project blueprint, version 1.0.0.

## Work loop

Read current state and the relevant route in AGENTS. Inspect the affected code and rules. Agree on the outcome and how to check it. Do the work, verify it, update the documents whose facts changed, then report the results and their limits. Current state is the only status document, so don't start another.

## Branches, commits and publishing

- Work happens on a branch and reaches `main` through a pull request merged with **Rebase and merge**. That keeps every commit and a straight-line history, which re-signing needs.
- Commits are authored as David Lonjon <david.lonjon@gmail.com>, with no AI co-author or session lines. The README's "How I used AI" section covers AI use.
- The repository stays private until it is ready.

Before making the repository public:

1. Sign every commit on the owner's machine. The private key never goes into a cloud environment. One-time setup with git 2.34 or later:

   ```bash
   git config --global gpg.format ssh
   git config --global user.signingkey ~/.ssh/id_ed25519.pub
   git config --global commit.gpgsign true
   ```

   On GitHub, add the same public key under Settings → SSH and GPG keys → New SSH key, with Key type **Signing Key**. `david.lonjon@gmail.com` must be a verified email on the account. Then re-sign the whole history and push it. This rewrites commit IDs, which is harmless while the repository is private:

   ```bash
   git checkout main && git pull
   git rebase --root --exec 'git commit --amend --no-edit --no-verify -S'
   git push --force-with-lease origin main
   ```

   Re-signing gives every commit a new ID, so then replace the ID in `.git-blame-ignore-revs` with the new one of the formatting commit, from `git log --format=%H --grep='^Format the code with Prettier$'`.

2. Scan the re-signed history for secrets with `gitleaks git .`, which CI also runs.
3. Make the repository public.

## Verification

CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs every check below on each pull request and each push to `main`, on Node 22.18 and 26, and scans the whole history for secrets. Run them locally before pushing.

- `node scripts/check-docs.ts` (Node 22.18 or later, no dependencies, no network) checks the root and `docs/` Markdown. It checks that the core files exist, that local links and anchors resolve outside code blocks, that the rule index points to unique anchors, and that the archived brief matches its checksum. It does not check external links or whether the content is right.
- `node --test scripts/check-docs.test.ts` tests the checker itself.
- `git diff --check` catches whitespace errors.

Application checks, from the repository root after `npm install`:

- `npm test` runs the Convex tests with Vitest and `convex-test`, in memory, with no deployment. [`convex/access.test.ts`](../convex/access.test.ts) lists every public function: a new one fails the test until it is added there. `npm run test:coverage` adds a coverage report of `convex/`, and fails below 95% of statements, lines and functions or 85% of branches.
- `npm run typecheck` type-checks the app and, separately, the `convex/` folder with its own settings. Both are `strict` and use `noUncheckedIndexedAccess`.
- `npm run lint` runs ESLint with the Next.js rules, Convex's own rules (`@convex-dev/eslint-plugin`, which also checks that every public function starts with an access check), and type-aware rules against unhandled promises. A warning fails it too.
- `npm run format:check` checks the formatting with Prettier, and `npm run format` fixes it. Markdown is left to the documentation checker.
- `npx knip` reports unused files, exports and dependencies. convex-test loads every Convex module, so knip counts all their exports as used: it can't find unused helpers in `convex/`.
- `npm run build` builds the app. It needs `NEXT_PUBLIC_CONVEX_URL` in the environment or `.env.local`; the Clerk keys are only read at run time.
- `npm audit --omit=dev` checks the production dependencies for known vulnerabilities. The development tools carry one moderate advisory, in `minimatch` through ESLint: it is fixed only in minimatch 11, a major version above the ones ESLint and its plugins depend on, and it concerns linting, not the app. Dependabot ([`.github/dependabot.yml`](../.github/dependabot.yml)) proposes updates weekly, for releases at least a week old.
- `gitleaks git .` scans the whole history for secrets. [`.gitleaks.toml`](../.gitleaks.toml) allows one known false positive.
- `node scripts/check-workflows.ts` checks the n8n workflow JSON in `n8n/workflows`: no secret-looking values or values from `.env`, no pinned data, credentials referenced only by ID and name, every HMAC node using a credential, the error workflow linked, and no data kept from successful runs. `node --test scripts/check-workflows.test.ts` tests it.

Git hooks ([`lefthook.yml`](../lefthook.yml)), installed by `npm install`, format and lint the staged files before each commit.

Never list a check as passing before it exists.
