# Decision 0005: An outbox delivers events to n8n, with retries

Status: accepted (built and checked, 2026-10-30)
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

Partly built on 2026-10-30. Step 2: every request mutation writes its outbox rows in its own transaction. Step 4: delivery (`convex/outbox.ts`) with 5 attempts, retried after 10 s, 1 min, 5 min and 30 min, and failed rows marked with their last error. Checked live: with nothing listening on n8n's port, the first attempt failed, and the retry 10 seconds later reached a stand-in webhook. Step 6 added the admin view: failed deliveries, and those being retried, appear under "Failed automations" on the admin page. In step 8, n8n's webhook was changed to answer as soon as the request is verified, before sending the email: when the mail server was down, n8n had kept Convex waiting past its timeout, Convex had sent the event again, and the email went out twice once the server returned. Convex now retries only when n8n itself can't be reached, and an email failure is n8n's to report. On 2026-11-01, the review found that a crash during an attempt left its row pending forever, since Convex runs a scheduled action at most once: a sweep every five minutes now counts such an attempt as failed. Delivery is at least once, and the event ID lets n8n recognize a repeat. On 2026-11-02, admins got a Retry button on a failed delivery, which resets its attempts and sends it again with the same event ID, and is recorded in the audit log.
