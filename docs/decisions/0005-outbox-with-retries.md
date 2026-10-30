# Decision 0005: An outbox delivers events to n8n, with retries

Status: proposed (2026-10-30), to accept once built
Date: 2026-10-30

## Context and evidence

When a request is created or changes status, Convex must call n8n ([RULE-014](../rules.md#rule-014)), and failures must be retried and visible ([RULE-018](../rules.md#rule-018)). Convex mutations cannot make HTTP calls, because a mutation can be retried or rolled back, and a sent message can't be taken back. Calls happen in actions, which Convex does not retry on its own.

## Alternatives

- **Schedule an action and let it fail:** simple, but a failure vanishes. The brief rules this out.
- **A Convex component for retries (action retrier or workpool):** less code to write, but more hidden behavior to explain.
- **A small outbox table:** the mutation that changes the request also inserts a delivery row, in the same transaction, and schedules an action to send it. On failure, the action records the error and schedules the next attempt with a growing delay. After the last attempt it marks the row failed.

## Decision

Proposed: the outbox table, written by hand, with a small number of attempts (for example 5, from seconds up to about an hour). The admin view of failed automations reads failed rows.

## Consequences

- A notification exists only if the change was saved, because both happen in one transaction.
- Each delivery carries a stable event ID, so n8n can recognize a repeat.
- The delays and the number of attempts are settings, documented in the README.

Partly built on 2026-10-30 (step 2): every request mutation writes its outbox rows in its own transaction, and tests check who each one goes to. Sending, retries and failure marking arrive in step 4.
