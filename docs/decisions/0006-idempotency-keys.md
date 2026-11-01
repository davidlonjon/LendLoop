# Decision 0006: Idempotency keys on every write-back

Status: accepted (built and checked, 2026-10-30)
Date: 2026-10-30

## Context and evidence

The brief asks that write-backs be idempotent "so retries do not create duplicate records or reminders" ([RULE-017](../rules.md#rule-017)). n8n retries failed HTTP calls, and someone can rerun the daily workflow by hand.

## Alternatives

- **No key, insert every time:** each retry adds a record.
- **A key checked by Convex:** each write-back carries a key that the record stores. A second write with the same key finds the existing record and changes nothing. Convex runs each mutation as a serializable transaction, so two concurrent writes with the same key cannot both insert.

## Decision

Proposed:

- A reminder's key is `reminder:<loanId>:<YYYY-MM-DD>`, and a notification's key is the outbox event ID.
- The overdue list leaves out loans already recorded as reminded that day, so a rerun doesn't email the borrower again.

## Consequences

- Delivery is at least once. If the email is sent but every retry of its write-back fails, a rerun the same day can send a second reminder. Exactly-once delivery isn't possible across two systems. The README states this limit.
- Key lookups need an index on the key.

Convex's side built on 2026-10-30 (step 4): `automation.recordEvent` stores each key once and answers `duplicate` for a repeat, and the overdue list skips loans with that day's reminder key. Only sent reminders are written back, so a failed email leaves the loan in the list for a rerun. On 2026-11-01, the review found that one refused address made n8n retry the whole Send Email node, so the reminders before it went out three times and none was recorded: that node now handles each loan on its own, without retries. The n8n workflows send these keys since step 5. Checked live on 2026-10-30: a second scheduled run a minute after the first sent no new reminders.
