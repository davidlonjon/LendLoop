# Decision 0004: Signed requests between Convex and n8n

Status: accepted (built and checked, 2026-10-30)
Date: 2026-10-30

## Context and evidence

The brief asks to "sign webhook payloads (e.g. HMAC with a shared secret) and verify signatures on the receiving side", in both directions, with secrets kept out of code and exported workflows ([RULE-016](../rules.md#rule-016)).

Facts about n8n 2 that shape the design:

- n8n's Webhook node has no built-in signature check.
- Code nodes can't read environment variables by default (`N8N_BLOCK_ENV_ACCESS_IN_NODE` is `true`).
- A signature must be checked against the exact bytes received. The Webhook node's Raw Body option keeps them, whereas re-encoding the parsed JSON can change them.

## Alternatives

- **A static secret header:** proves who sent the request, not that the content is intact, and a captured request can be replayed forever.
- **A JWT signed with a shared secret, carrying a hash of the body:** works, but it's more moving parts for the same result.
- **HMAC-SHA256 over the timestamp and the body:** the common webhook pattern (Stripe, GitHub, Slack). It is simple to explain.

## Decision

Proposed:

- The sender computes `HMAC-SHA256(secret, timestamp + "." + rawBody)` and sends it in an `X-LendLoop-Signature` header, with the Unix timestamp in `X-LendLoop-Timestamp`.
- The receiver rejects requests older than 5 minutes, recomputes the signature over the raw body, and compares the two in constant time before using the content.
- Each direction has its own secret: one for Convex → n8n, one for n8n → Convex. A leaked secret then lets an attacker forge requests in one direction only.
- Convex keeps both secrets in its environment variables. n8n keeps them in credentials and computes or checks signatures with its Crypto node, so the secrets never appear in a workflow's exported JSON.

## Consequences

- Still to verify: the Crypto node can use a credential for its HMAC secret, and the Raw Body option gives the exact bytes (see [current state](../current-state.md#blockers-and-unknowns)).
- Clocks must roughly agree. 5 minutes allows for small drift.
- The 5-minute window limits replays without removing them entirely. Idempotency keys ([decision 0006](0006-idempotency-keys.md)) make a replayed write-back harmless.

Convex's side built on 2026-10-30 (step 4): `convex/lib/signing.ts` signs and checks, using Web Crypto's `verify` for the constant-time comparison, and also rejects timestamps more than 5 minutes in the future. Signatures are lowercase hex. Tests pass, and signatures made with `openssl` were accepted in a live check. n8n's side built on 2026-10-30 (step 5): the Crypto node takes its secret from a credential, and Extract From File gives the raw body as text, so the signature covers the exact bytes received. n8n has no constant-time comparison node, so a Code node compares the two signatures in a loop that takes the same time whatever they contain. Checked live: unsigned, forged and 10-minute-old requests got 401, and a correctly signed body with odd formatting and accented letters was accepted.
