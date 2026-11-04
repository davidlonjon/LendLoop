# Rule index

Routes from each rule ID to its exact wording in [rules](rules.md), its example in [scenarios](scenarios.md) and its tests. Scope lives in the [README](../README.md#what-it-does). Tests stay "—" until a real test exists. A retired ID keeps its row with the reason, and an ID is never reused.

## Access

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-001 | active | [Identity comes from the session](rules.md#rule-001) | [Example](scenarios.md#scenario-rule-001) | [access](../convex/access.test.ts), [users](../convex/users.test.ts), [loans](../convex/loans.test.ts) |
| RULE-002 | active | [Two roles, granted outside the app](rules.md#rule-002) | [Example](scenarios.md#scenario-rule-002) | [access](../convex/access.test.ts), [users](../convex/users.test.ts) |
| RULE-003 | active | [Admins have three extra powers over other people's data](rules.md#rule-003) | [Example](scenarios.md#scenario-rule-003) | [admin](../convex/admin.test.ts) |
| RULE-004 | active | [Users act only on their own listings and requests](rules.md#rule-004) | [Example](scenarios.md#scenario-rule-004) | [tools](../convex/tools.test.ts) |

## What people see

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-005 | active | [The public tool list shows only name, category and photo](rules.md#rule-005) | [Example](scenarios.md#scenario-rule-005) | [tools](../convex/tools.test.ts), [photos](../convex/photos.test.ts) |

## Listings

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-006 | active | [Listing fields are checked in Convex](rules.md#rule-006) | [Example](scenarios.md#scenario-rule-006) | [tools](../convex/tools.test.ts), [photos](../convex/photos.test.ts) |
| RULE-007 | active | [Removing a listing hides it and keeps its history](rules.md#rule-007) | [Example](scenarios.md#scenario-rule-007) | [tools](../convex/tools.test.ts) |

## Requests and loans

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-008 | active | [Request statuses](rules.md#rule-008) | [Example](scenarios.md#scenario-rule-008) | [loans](../convex/loans.test.ts) |
| RULE-009 | active | [A request must be possible](rules.md#rule-009) | [Example](scenarios.md#scenario-rule-009) | [loans](../convex/loans.test.ts) |
| RULE-010 | active | [Approving declines the overlapping requests](rules.md#rule-010) | [Example](scenarios.md#scenario-rule-010) | [loans](../convex/loans.test.ts) |
| RULE-011 | active | [Borrowers can cancel before the loan starts](rules.md#rule-011) | [Example](scenarios.md#scenario-rule-011) | [loans](../convex/loans.test.ts) |
| RULE-012 | active | [Only the lender marks a loan returned](rules.md#rule-012) | [Example](scenarios.md#scenario-rule-012) | [loans](../convex/loans.test.ts) |
| RULE-013 | active | [When a loan is overdue](rules.md#rule-013) | [Example](scenarios.md#scenario-rule-013) | [loans](../convex/loans.test.ts), [automation](../convex/automation.test.ts) |

## Automation

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-014 | active | [The other party is notified](rules.md#rule-014) | [Example](scenarios.md#scenario-rule-014) | [loans](../convex/loans.test.ts), [automation](../convex/automation.test.ts); the emails were checked live ([verification](verification.md#how-it-was-checked)) |
| RULE-015 | active | [Messages carry only what the receiver needs](rules.md#rule-015) | [Example](scenarios.md#scenario-rule-015) | [loans](../convex/loans.test.ts), [automation](../convex/automation.test.ts) |
| RULE-016 | active | [Every request between Convex and n8n is signed](rules.md#rule-016) | [Example](scenarios.md#scenario-rule-016) | [automation](../convex/automation.test.ts); n8n's checks were tested live ([verification](verification.md#how-it-was-checked)) |
| RULE-017 | active | [Retries create no duplicates](rules.md#rule-017) | [Example](scenarios.md#scenario-rule-017) | [automation](../convex/automation.test.ts); a rerun was tested live ([verification](verification.md#how-it-was-checked)) |
| RULE-018 | active | [Failures are retried, then made visible](rules.md#rule-018) | [Example](scenarios.md#scenario-rule-018) | [automation](../convex/automation.test.ts), including the admin view and its counts, an admin's retry of a failed delivery, an attempt that stops without a result and a missed reminder run; the error workflow and a backend killed mid-delivery were tested live ([verification](verification.md#how-it-was-checked)) |

## Accountability

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-019 | active | [Admin actions are recorded](rules.md#rule-019) | [Example](scenarios.md#scenario-rule-019) | [admin](../convex/admin.test.ts), [access](../convex/access.test.ts), [automation](../convex/automation.test.ts) for a retried delivery |

## Limits

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-020 | active | [Limits per user](rules.md#rule-020) | [Example](scenarios.md#scenario-rule-020) | [limits](../convex/limits.test.ts) |

## Retention

| ID | Status | Rule | Scenario | Tests |
|---|---|---|---|---|
| RULE-021 | active | [Notifications forget their recipient after 30 days](rules.md#rule-021) | [Example](scenarios.md#scenario-rule-021) | [retention](../convex/retention.test.ts) |
