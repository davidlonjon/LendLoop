# Current state

Updated: 2026-10-30. Phase: design written, building not started.

## Delivered

- The brief, archived word for word with its checksum ([sources](sources/README.md)).
- The requirements checklist and scope ([SPEC](../SPEC.md)).
- 18 rules, each with an example ([index](behaviors.md)).
- The proposed design ([architecture](architecture.md)) and seven decision records ([decisions](decisions/README.md)).
- The documentation checker, ported from Python to TypeScript, with tests.
- No application code yet.

## Active objective and scope

Build LendLoop as described in SPEC, starting with step 1 of the plan below.

## Blockers and unknowns

**Waiting on the owner**

- Clerk development keys. The owner is creating the Clerk app (with its Convex integration turned on) and adding `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to the environment's secrets. Only a new session sees them.

**To verify early**

1. Actions in the local Convex deployment can reach n8n at `localhost:5678`, and n8n in Docker can reach Convex's HTTP endpoints through `host.docker.internal`. Also find out which local ports Convex uses.
2. What the Clerk token gives Convex. If the email is missing, add it to the token.
3. n8n 2's Crypto node can take its HMAC secret from a credential, and the Webhook node's Raw Body option gives the exact bytes received.
4. Importing workflows from the command line keeps their IDs, so the link to the error workflow survives.
5. The error workflow runs only for automatic runs, not manual ones. Confirm this, and document how a reviewer can see it work.

**Open question**

- What happens to an approved loan that hasn't started when its listing is removed? [RULE-007](rules.md#rule-007) only covers pending requests and loans in progress. Proposal: cancel it and notify the borrower, like a pending request.

**Possible snags (unverified)**

- `create-next-app` may refuse a folder that isn't empty. If so, scaffold in a temporary folder and move the files in.
- Next.js's TypeScript settings may type-check `scripts/` and reject the `.ts` import in `scripts/check-docs.test.ts`. If so, allow it or exclude `scripts/`.

## Next concrete action

The build plan, in order:

1. Set up Next.js, the local Convex deployment and Clerk. Sign-in works, users are created on their first visit, and the first admin is granted from the command line. Settle items 1 and 2 above.
2. Listings and requests, with every rule enforced in Convex, and tests linked from the [index](behaviors.md).
3. Pages: public, all tools, my listings, my requests, incoming requests, admin.
4. Signing helpers, the outbox and the HTTP endpoints, with tests.
5. docker-compose with n8n and Mailpit, and the three workflows. Settle items 3 to 5, then export the workflows and check the JSON.
6. Bonus: automation activity on each loan, and the admin view of failed automations.
7. Seed script (including an overdue loan), README, production note, "How I used AI".
8. Check every flow end to end in a browser, and record the evidence here.

## Verification evidence

- `node scripts/check-docs.ts` passes: 20 Markdown files, 162 links, 18 active rules, 1 registered archive file.
- `node --test scripts/check-docs.test.ts` passes 11 of 11 tests.
- On a blueprint project generated with every module, the TypeScript checker gave output identical to the Python original, both on clean files and with 11 planted errors.

None of this tests any product behavior. No application exists yet.
