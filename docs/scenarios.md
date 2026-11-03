# Scenarios

One concrete example per rule in [rules](rules.md), including the failure cases that matter. An example is not a test. The [index](behaviors.md) links the tests once they exist.

In these examples, Alice owns a drill and Bob borrows it. Carol is another user and Dana is an admin. Today is 2026-11-10.

<a id="scenario-rule-001"></a>

## Example for RULE-001

Given: Bob is signed in.
When: he calls the "approve request" function with an argument claiming to be Alice.
Then: Convex ignores the argument, identifies Bob from his session, and refuses because Bob isn't the lender. A call to the same function with no session at all is refused before anything is read.

<a id="scenario-rule-002"></a>

## Example for RULE-002

Given: Carol is a user.
When: she looks for a way to make herself an admin, through the pages or by calling Convex functions directly.
Then: she finds none, because no function the browser can call accepts a role. Dana became an admin only through the operator's command.

<a id="scenario-rule-003"></a>

## Example for RULE-003

Given: Dana is an admin, and Bob has a pending request for Alice's drill.
When: Dana opens all loans, marks Alice as Trusted Lender, then tries to approve Bob's request.
Then: the first two work; all loans lists the current and returned loans, not Bob's pending request, which isn't a loan yet. The approval is refused, because only Alice can approve requests for her drill.

<a id="scenario-rule-004"></a>

## Example for RULE-004

Given: Alice owns the drill.
When: Carol tries to edit the drill's description.
Then: Convex refuses, because Carol doesn't own the listing, even if she calls the function directly.

<a id="scenario-rule-005"></a>

## Example for RULE-005

Given: Alice's drill is free today, her ladder is lent out from 2026-11-08 to 2026-11-12, and her saw was due back on 2026-11-09 but is not marked returned.
When: a signed-out visitor opens the home page.
Then: the list shows `{ name: "Drill", category: "Power tools", photoUrl: null }`, and no ladder or saw; once Alice adds a photo to the drill, `photoUrl` is its address. The data received by the browser contains no owner, description, condition or ID. A photo straight from her phone, with the GPS position of her home in its EXIF, is stored without it; sent to Convex with it, it is refused.

<a id="scenario-rule-006"></a>

## Example for RULE-006

Given: Alice is signed in.
When: she submits a listing with category "Weapons", a 1,000-character description, or a name holding a line break or U+202E (which shows what follows it reversed) by calling Convex directly, or uploads as its photo a text file named `photo.png`, or a 6 MB image, or saves a listing with a photo Bob uploaded.
Then: Convex rejects it, and nothing is saved or stored. A PNG of 1 MB is accepted, and when she replaces it later, the old file is deleted. A photo she uploads and never saves is deleted a day later.

<a id="scenario-rule-007"></a>

## Example for RULE-007

Given: Bob has borrowed the drill from 2026-11-08 to 2026-11-12, and has another approved loan for 2026-11-25 to 2026-11-26. Carol has a pending request for 2026-11-20 to 2026-11-21.
When: Alice removes the drill.
Then: the drill disappears from every list. Carol's request and Bob's later loan become `cancelled`, and both are notified. Bob's current loan stays, and he will be reminded if it becomes overdue.

<a id="scenario-rule-008"></a>

## Example for RULE-008

Given: Bob's request was declined.
When: Alice tries to approve it.
Then: Convex refuses, because `declined` is final.

<a id="scenario-rule-009"></a>

## Example for RULE-009

Given: the drill is lent to Carol from 2026-11-12 to 2026-11-14.
When: Bob requests 2026-11-14 to 2026-11-16, Alice requests her own drill, or someone requests a start date of 2026-11-09, a start more than 90 days ahead (2027-02-09), or 31 days (2026-11-15 to 2026-12-15).
Then: all five are refused. A request from Bob for 2026-11-15 to 2026-11-16 is accepted, and so would be one starting on 2027-02-08 or one of 30 days. Had Carol's loan ended on 2026-11-09 without the drill being returned, every request for it would be refused, whatever its dates, until Alice marks it returned.

<a id="scenario-rule-010"></a>

## Example for RULE-010

Given: Bob asked for 2026-11-15 to 2026-11-17, and Carol for 2026-11-16 to 2026-11-18.
When: Alice approves Bob's request.
Then: Carol's request is declined in the same transaction, and Carol is notified. Had Alice waited until 2026-11-16, after Bob's start date, Convex would have refused the approval. Had the drill been overdue from an earlier loan, Convex would have refused it too, leaving Bob's request pending until Alice marks the drill returned.

<a id="scenario-rule-011"></a>

## Example for RULE-011

Given: Bob's approved loan runs from 2026-11-15 to 2026-11-17.
When: Bob cancels on 2026-11-10.
Then: the loan becomes `cancelled` and Alice is notified. The same attempt on 2026-11-15, the start date, is refused.

<a id="scenario-rule-012"></a>

## Example for RULE-012

Given: Bob is borrowing the drill.
When: Bob tries to mark it returned.
Then: Convex refuses. When Alice marks it returned, the loan becomes `returned` and Bob is notified. Alice cannot mark returned a loan that starts on 2026-11-15, because it hasn't started.

<a id="scenario-rule-013"></a>

## Example for RULE-013

Given: Bob's loan ended on 2026-11-09 and the drill is not marked returned.
When: the overdue list is fetched on 2026-11-10.
Then: Bob's loan is in it. A loan ending on 2026-11-10 is not overdue until 2026-11-11.

<a id="scenario-rule-014"></a>

## Example for RULE-014

Given: Bob has just requested the drill.
When: the request is saved.
Then: Alice gets one email, and Bob gets none. When Alice approves, Bob gets one email, and Alice gets none.

<a id="scenario-rule-015"></a>

## Example for RULE-015

Given: Alice approves Bob's request.
When: Convex calls the n8n webhook.
Then: the payload holds the event ID and type, Bob's email and first name, "Drill", the dates and `approved`, and nothing about Alice.

<a id="scenario-rule-016"></a>

## Example for RULE-016

Given: someone has captured a genuine signed request from yesterday, and someone else forges one without the secret.
When: either is sent to n8n or to Convex.
Then: both are rejected before their content is used, the first because its timestamp is too old, the second because its signature doesn't match.

<a id="scenario-rule-017"></a>

## Example for RULE-017

Given: n8n reminded Bob today, and its write-back reached Convex.
When: the n8n node retries the same write-back, and later someone runs the reminder workflow again by hand.
Then: Convex keeps one reminder record, and the second run doesn't include Bob's loan, so Bob receives one email.

<a id="scenario-rule-018"></a>

## Example for RULE-018

Given: n8n is stopped.
When: Alice approves Bob's request.
Then: Convex retries the delivery with growing delays. After the last attempt, it is marked failed and appears in the admin view of failed automations. If n8n comes back in time, Bob gets his email. If the Convex backend stops in the middle of an attempt, that attempt counts as failed, and the next one follows. If n8n is still stopped at 08:00 on a day when a loan is overdue, that loan gets no reminder, and at 09:20 UTC admins see that one overdue loan had no reminder. Once n8n is back, Dana, an admin, retries the failed delivery from the Admin page: it is sent again from its first attempt, Bob gets his email, and the audit log shows "Dana retried a failed email to Bob about “Drill”". Carol, a user, can't retry it, even calling Convex directly.

<a id="scenario-rule-019"></a>

## Example for RULE-019

Given: Dana is an admin.
When: she removes Alice's drill and marks Alice as Trusted Lender, then an operator makes Carol an admin from the command line.
Then: the audit log shows, newest first, "An operator made Carol an admin", "Dana marked Alice as Trusted Lender" and "Dana removed Alice's listing “Drill”", each with its time. When Alice removes a listing of her own, nothing is added. Carol, while still a user, can't read the log.

<a id="scenario-rule-020"></a>

## Example for RULE-020

Given: Alice has 10 active listings, and Bob has 10 pending requests.
When: Alice lists an 11th tool, and Bob asks for an 11th one.
Then: both are refused, Alice told to remove a listing, Bob to cancel a request or wait for answers. Once Alice removes a listing she can add another, and once she declines one of Bob's requests he can send another.

<a id="scenario-rule-021"></a>

## Example for RULE-021

Given: Alice approved Bob's request for the drill on 2026-10-01, and the approval email was delivered; another notification that day failed after its last attempt.
When: the daily job runs on 2026-10-30, then on 2026-11-01.
Then: on 2026-10-30 both records still hold Bob's email and first name. On 2026-11-01 neither does; each still says it was an approval email for the drill, with its dates and its status. Bob's loan still shows "Approval email sent to the borrower", the failure still shows on the Admin page, and Dana can no longer retry it.
