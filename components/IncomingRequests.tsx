"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { LoanRow } from "./LoanRow";
import { RequestGroups } from "./RequestGroups";
import { firstPage } from "./ShowMore";
import { Button } from "@/components/ui/button";
import { ButtonLink, Empty, ErrorText, PageHeader } from "./common";
import { useRunner } from "./useRunner";
import { toast } from "sonner";

type Request = PaginatedQueryItem<typeof api.loans.listIncoming>;

export function IncomingRequests() {
  // One paginated list per group, each with its own Show more.
  const overdue = usePaginatedQuery(api.loans.listIncoming, { group: "overdue" }, firstPage);
  const pending = usePaginatedQuery(api.loans.listIncoming, { group: "pending" }, firstPage);
  const approved = usePaginatedQuery(api.loans.listIncoming, { group: "approved" }, firstPage);
  const past = usePaginatedQuery(api.loans.listIncoming, { group: "past" }, firstPage);
  return (
    <>
      <PageHeader
        title="Incoming requests"
        description="Requests for the tools you lend, and your loans."
      />
      <RequestGroups
        // Overdue loans first: they need something done (RULE-013).
        groups={[
          { title: "Overdue", list: overdue },
          { title: "Waiting for you", list: pending },
          { title: "Loans", list: approved },
          { title: "Past", list: past },
        ]}
        empty={
          <Empty action={<ButtonLink href="/listings?new=1">List a tool</ButtonLink>}>
            Nobody has asked to borrow your tools yet. Requests for the tools you list show here.
          </Empty>
        }
        row={(request) => <IncomingRow key={request._id} request={request} />}
      />
    </>
  );
}

function IncomingRow({ request }: { request: Request }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, pending, error } = useRunner();
  const today = todayUtc();
  const loanId = request._id;
  const borrower = request.borrowerFirstName ?? "The borrower";

  return (
    <LoanRow loan={request} party={`asked by ${request.borrowerFirstName ?? "a neighbor"}`}>
      {request.status === "pending" &&
        (request.startDate < today ? (
          // RULE-010: too late to approve once the start date has passed.
          <span className="text-sm text-muted-foreground">Start date passed</span>
        ) : request.toolOverdue ? (
          // RULE-010: not until the tool is back from its overdue loan.
          <span className="text-sm text-muted-foreground">Not returned from its last loan yet</span>
        ) : (
          <Button
            disabled={pending}
            onClick={() =>
              void run(() => approve({ loanId })).then(
                (ok) =>
                  ok && toast.success("Approved", { description: `${borrower} has been emailed.` }),
              )
            }
          >
            Approve
          </Button>
        ))}
      {request.status === "pending" && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(() => decline({ loanId })).then((ok) => ok && toast.success("Declined"))
          }
        >
          Decline
        </Button>
      )}
      {/* RULE-012: only once the loan has started. */}
      {request.status === "approved" && request.startDate <= today && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(() => markReturned({ loanId })).then(
              (ok) => ok && toast.success("Marked returned"),
            )
          }
        >
          Mark returned
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </LoanRow>
  );
}
