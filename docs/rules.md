# Rules

The exact behavior LendLoop enforces. Each rule has a stable ID, an example in [scenarios](scenarios.md) and, once built, a test listed in the [index](behaviors.md). The brief sets most of them; [decision 0007](decisions/0007-rules-for-gaps-in-the-brief.md) explains the rules that fill its gaps. How a rule is implemented belongs in [architecture](architecture.md) and the decision records.

Dates are calendar days written `YYYY-MM-DD`, and "today" is the current date in UTC everywhere.

## Access

<a id="rule-001"></a>

### RULE-001 — Identity comes from the session

Every Convex function the browser can call identifies the caller from the Clerk session (`ctx.auth`), never from an argument. Without a session, every call fails except the public tool list ([RULE-005](#rule-005)). The rules on this page are enforced in Convex. The UI only reflects them.

<a id="rule-002"></a>

### RULE-002 — Two roles, granted outside the app

Every account is a `user` by default. Only an operator can make someone an `admin`, from the command line. No page and no function the browser can call can change a role.

<a id="rule-003"></a>

### RULE-003 — Admins have three extra powers over other people's data

On top of what every user can do, an admin can:

- remove any listing, with the effects of [RULE-007](#rule-007);
- view all loans: every approved request, current (overdue included) or returned. Pending, declined and cancelled requests aren't loans, so they aren't listed;
- mark or unmark a lender as Trusted Lender.

These are the only ways an admin acts on other people's listings, loans or accounts. Admins cannot edit other people's listings, approve or decline other people's requests, or mark other people's loans as returned.

Admins also have tools for running the app, which change no one's listings, loans or accounts: they see failed automations and can retry a failed delivery ([RULE-018](#rule-018)), and they read the audit log ([RULE-019](#rule-019)).

<a id="rule-004"></a>

### RULE-004 — Users act only on their own listings and requests

A user can create listings, and can edit or remove only the listings they own. On a request, a user acts only as its borrower (create, cancel) or as the lender of its tool (approve, decline, mark returned).

## What people see

<a id="rule-005"></a>

### RULE-005 — The public tool list shows only name, category and photo

Signed-out visitors see the active tools that are not lent out today. A tool is lent out from the start date of an approved loan until its lender marks it returned, even after the end date has passed. The Convex query returns only each tool's name, its category and the address of its photo if it has one, nothing else: no owner, no description, no ID.

The brief asks for name and category only. The owner chose to show photos too, knowing it departs from the brief ([decision 0009](decisions/0009-ui-redesign.md)).

A photo carries no hidden details: Convex refuses one with EXIF or XMP, where phones write details such as the GPS position it was taken at, with IPTC, a comment or text, which can name a place, or with anything after the image's end, where phones put a second image with its own EXIF, so that a photo shown to anyone can't give away where its lender lives. The form removes them before sending the photo ([RULE-006](#rule-006)).

## Listings

<a id="rule-006"></a>

### RULE-006 — Listing fields are checked in Convex

- Name: required, at most 80 characters, with no control characters (line breaks, tabs and the like) and none of the characters that reverse or isolate the direction of the text after them, which could make a name read differently from what it holds, on the page and in emails.
- Category: one of Power tools, Hand tools, Garden, Kitchen, Camping, Cleaning, Other.
- Condition: one of New, Good, Fair, Worn.
- Description: required, at most 280 characters, with none of those characters either, except line breaks.
- Photo: optional, a JPEG, PNG or WebP image of at most 5 MB. Convex checks the file's size and its first bytes before storing it, whatever its name or the type the browser gives, and stores it with the type its bytes show. It must carry no hidden details ([RULE-005](#rule-005)); the form redraws each photo, at most 1,600 pixels on its longest side, then keeps only the picture's blocks, since Safari adds EXIF (the picture's size and colors) to the file it draws. Only the user who uploaded a photo can save it with a listing, and only with one. A photo picked and then replaced, removed or left unsaved is deleted; a daily job deletes any upload not saved with a listing a day after it came, and a user has at most 10 photos waiting to be saved. Replacing or removing a listing's photo deletes the old file, and so does removing the listing.

Convex rejects anything else, whatever the form allows.

<a id="rule-007"></a>

### RULE-007 — Removing a listing hides it and keeps its history

A removed tool disappears from every tool list. Its pending requests, and its approved loans that have not started (start date after today), become `cancelled`, and their borrowers are notified. A loan in progress stays tracked, reminders included, until it is returned. Nothing is deleted.

## Requests and loans

<a id="rule-008"></a>

### RULE-008 — Request statuses

- `pending` can become `approved`, `declined` or `cancelled`.
- `approved` can become `returned`, or `cancelled` before its start date.
- `declined`, `cancelled` and `returned` are final.

Overdue is not a status. It is worked out from the dates ([RULE-013](#rule-013)). An approved request is also called a loan.

<a id="rule-009"></a>

### RULE-009 — A request must be possible

A borrow request is accepted only when:

- the tool is active (not removed);
- the borrower is not the tool's owner;
- the start date is today or later, and the end date is on or after the start date;
- the start date is at most 90 days from today, and the loan lasts at most 30 days. This booking window keeps a tool's approved loans, which Convex reads on every request and approval, to a few months' worth;
- the dates do not overlap an approved loan of that tool;
- the tool has no overdue loan ([RULE-013](#rule-013)). An overdue loan has no end until its lender marks it returned, as for the public list ([RULE-005](#rule-005)), so it blocks every new request for the tool.

Both dates are included in the loan.

<a id="rule-010"></a>

### RULE-010 — Approving declines the overlapping requests

Only the lender approves or declines a pending request. Approval is refused once the request's start date has passed, or while the tool has an overdue loan, and checks for overlap with approved loans again, in the same transaction. A pending request for an overdue tool stays pending: the lender can decline it, or approve it once the tool is marked returned. Approving a request declines every other pending request for that tool whose dates overlap it, and their borrowers are notified.

<a id="rule-011"></a>

### RULE-011 — Borrowers can cancel before the loan starts

A borrower can cancel their own request while it is pending, or while it is approved and its start date is after today.

<a id="rule-012"></a>

### RULE-012 — Only the lender marks a loan returned

Only an approved loan whose start date is today or earlier can be marked returned, and only by its lender. A borrower cannot do it, so a borrower cannot stop their reminders by claiming they returned the tool.

<a id="rule-013"></a>

### RULE-013 — When a loan is overdue

A loan is overdue when it is approved, not returned, and its end date is before today.

## Automation

<a id="rule-014"></a>

### RULE-014 — The other party is notified

Each new request and each status change sends one notification, to whoever did not cause it:

| Event | Notified |
|---|---|
| New request | Lender |
| Approved or declined by the lender | Borrower |
| Declined automatically ([RULE-010](#rule-010)) | Borrower |
| Cancelled by the borrower | Lender |
| Cancelled because the listing was removed | Borrower |
| Marked returned | Borrower |

<a id="rule-015"></a>

### RULE-015 — Messages carry only what the receiver needs

- A notification sent from Convex to n8n contains the event ID and type, the recipient's email and first name, the tool name, the dates and the new status.
- The overdue list sent to n8n contains, for each loan, its ID, the borrower's email and first name, the tool name and the end date.

Nothing else is sent: no other user's details, no tool descriptions, no full profiles. n8n does not keep the data of successful runs.

<a id="rule-016"></a>

### RULE-016 — Every request between Convex and n8n is signed

This applies in both directions. Before acting on a request, the receiver rejects it if the signature is missing or wrong, or if its timestamp is too old. [Decision 0004](decisions/0004-signed-requests-between-convex-and-n8n.md) describes the scheme.

<a id="rule-017"></a>

### RULE-017 — Retries create no duplicates

Each write-back from n8n carries an idempotency key. A second write with the same key changes nothing and still reports success. If the reminder workflow runs again on the same day, a loan already recorded as reminded that day gets no second reminder.

<a id="rule-018"></a>

### RULE-018 — Failures are retried, then made visible

Convex retries a failed delivery to n8n with growing delays. An attempt that stops before it records its result, for example because the backend restarted mid-delivery, counts as failed. After the last attempt, the delivery is marked failed and shown to admins. When an n8n run fails, the error workflow records the failure in Convex, where admins see it too. When overdue loans still have no reminder for the day at 09:20 UTC, over an hour after the daily run, Convex records that as a failure, since n8n doesn't make up a run it missed. No failure is silent. An admin can retry a failed delivery, unless its recipient's details were cleared ([RULE-021](#rule-021)): it starts again from its first attempt, with the same event ID, so n8n's write-back for it stays idempotent ([RULE-017](#rule-017)). Only a delivery marked failed can be retried, so one still being retried or already delivered isn't sent twice.

## Accountability

<a id="rule-019"></a>

### RULE-019 — Admin actions are recorded

Each time an admin uses a power on someone else, and each time an operator changes a role, an entry is added to the audit log: what was done, by which admin (or by an operator), to whom, the listing if there is one, and when. These are an admin removing another user's listing, marking or unmarking a Trusted Lender, retrying a failed delivery, which emails its recipient again ([RULE-018](#rule-018)), and granting or removing admin. Removing your own listing is an ordinary action and is not recorded, and neither is a call that changes nothing. Entries are only ever added: no function edits or deletes one, and no function the browser can call takes one as an argument. Only admins can read the log, which names people by first name.

## Limits

<a id="rule-020"></a>

### RULE-020 — Limits per user

A user has at most 10 active listings, not counting removed ones, and at most 10 pending requests as a borrower. Admins have the same limits. Convex refuses the 11th listing with "Remove a listing to add another." and the 11th pending request with "Cancel a request or wait for answers." A removed listing, and a request that is cancelled, declined or approved, frees a place.

## Retention

<a id="rule-021"></a>

### RULE-021 — Notifications forget their recipient after 30 days

Convex keeps a record of each notification, with the recipient's email and first name, so that it can deliver it and retry it. Thirty days after a notification was created, once it is delivered or failed, a daily job clears the email and first name from its record. The record keeps the notification's type and status, the tool name and the dates, which the activity lines and the admin view read. A notification still being delivered keeps them until it is delivered or fails. A cleared delivery can't be retried ([RULE-018](#rule-018)).
