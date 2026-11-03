# Decision 0007: Rules for the gaps in the brief

Status: accepted (owner, 2026-10-30; the booking window on 2026-11-03)
Date: 2026-10-30

## Context and evidence

The [brief](../sources/raw/take-home-brief.md) leaves several behaviors open. The owner chose the answers below on 2026-10-30, and the booking window on 2026-11-03. The exact rules live in [rules](../rules.md). This record keeps the reasons.

## Alternatives and decision

| Question | Options considered | Chosen | Why |
|---|---|---|---|
| Who marks a loan returned? | Lender only · borrower claims and lender confirms · either | Lender only ([RULE-012](../rules.md#rule-012)) | The lender knows the tool is back. A borrower can't silence reminders by claiming a return. |
| Which tools does the public page list? | Not lent out today · all active listings | Not lent out today ([RULE-005](../rules.md#rule-005)) | Matches the brief's contrast between "available tools" (public) and "all tools with availability status" (signed in). |
| What happens to overlapping pending requests when one is approved? | Declined automatically · left pending, approval blocked | Declined automatically ([RULE-010](../rules.md#rule-010)) | Nobody waits on a request that can't happen. |
| What happens when a listing with requests or a loan is removed? | Hide and keep history · block removal · delete everything | Hide and keep history ([RULE-007](../rules.md#rule-007)) | Removal always works, including for moderation. History stays for auditing. |
| What happens to an approved loan that hasn't started when its listing is removed? | Cancel it and notify the borrower · keep it | Cancel and notify ([RULE-007](../rules.md#rule-007)) | The tool is no longer offered, so the borrower should know right away. Chosen on 2026-10-30. |
| Is a tool still lent out once its loan is overdue? | Lent out until marked returned · available after the end date | Lent out until returned ([RULE-005](../rules.md#rule-005)) | The borrower still has it. Chosen on 2026-10-30, during step 2. |
| Can a tool with an overdue loan be requested, or a request for it approved? | Blocked until marked returned · allowed when the dates don't overlap | Blocked ([RULE-009](../rules.md#rule-009), [RULE-010](../rules.md#rule-010)) | The borrower still has it, so a new loan couldn't start. Pending requests stay pending rather than being declined, so the lender can approve them once it is back. Chosen by the owner on 2026-11-01, built on 2026-11-02. |
| Can a lender approve a request whose dates have started or passed? | Refuse after the start date · refuse after the end date · allow | Refuse after the start date ([RULE-010](../rules.md#rule-010)) | Mirrors the date check on new requests, and no loan is overdue the moment it is approved. Chosen on 2026-10-30, during step 2. |
| Can a loan be marked returned before it starts? | Refuse before the start date · allow | Refuse ([RULE-012](../rules.md#rule-012)) | A tool can't come back before it left. Chosen on 2026-10-30, during step 2. |
| How far ahead, and for how long, can a tool be requested? | No limit · a booking window | At most 90 days ahead, at most 30 days a loan ([RULE-009](../rules.md#rule-009)) | Convex reads a tool's approved loans whole on every request and approval. Without a limit, a borrower and a lender acting together could approve one-day loans years ahead until those reads hit Convex's limits, and the tool's page and requests would fail. 90 days is enough to plan a season ahead; 30 days covers a real loan. Chosen on 2026-11-03, after the security review found it. |

Proposed during planning and accepted together with the choices above:

- Request dates: [RULE-009](../rules.md#rule-009).
- The overdue definition and UTC dates: [RULE-013](../rules.md#rule-013).
- Who is notified: [RULE-014](../rules.md#rule-014).
- Cancellation by borrowers: [RULE-011](../rules.md#rule-011).
- Fixed category and condition lists: [RULE-006](../rules.md#rule-006).

The exact list values and length limits in RULE-006 are a routine choice and may be adjusted.

## Consequences

Each rule gets an example and a test ([index](../behaviors.md)).

## Supersession

None.
