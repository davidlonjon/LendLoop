"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { formatDate } from "./format";
import { LoanRow } from "./LoanRow";
import { RequestGroups } from "./RequestGroups";
import { firstPage } from "./ShowMore";
import { Button } from "@/components/ui/button";
import { ButtonLink, Empty, ErrorText, PageHeader } from "./common";
import { useRunner } from "./useRunner";
import { toast } from "sonner";

type Request = PaginatedQueryItem<typeof api.loans.listMine>;

export function MyRequests() {
  // One paginated list per group, each with its own Show more.
  const overdue = usePaginatedQuery(api.loans.listMine, { group: "overdue" }, firstPage);
  const pending = usePaginatedQuery(api.loans.listMine, { group: "pending" }, firstPage);
  const approved = usePaginatedQuery(api.loans.listMine, { group: "approved" }, firstPage);
  const past = usePaginatedQuery(api.loans.listMine, { group: "past" }, firstPage);
  return (
    <>
      <PageHeader
        title="My requests"
        description="What you've asked to borrow, and where each request stands."
      />
      <RequestGroups
        // Overdue loans first: they need something done (RULE-013).
        groups={[
          { title: "Overdue", list: overdue },
          { title: "Waiting for the lender", list: pending },
          { title: "Approved", list: approved },
          { title: "Past", list: past },
        ]}
        empty={
          <Empty action={<ButtonLink href="/tools">Browse all tools</ButtonLink>}>
            You haven&apos;t asked to borrow anything yet.
          </Empty>
        }
        row={(request) => <MyRequestRow key={request._id} request={request} />}
      />
    </>
  );
}

function MyRequestRow({ request }: { request: Request }) {
  const cancel = useMutation(api.loans.cancel);
  const { run, pending, error } = useRunner();
  // RULE-011: while pending, or approved and not yet started.
  const canCancel =
    request.status === "pending" ||
    (request.status === "approved" && request.startDate > todayUtc());
  return (
    <LoanRow
      loan={request}
      party={`from ${request.lenderFirstName ?? "a neighbor"}`}
      note={
        request.overdue
          ? `Due back ${formatDate(request.endDate)}. Please return it to ${request.lenderFirstName ?? "its lender"}.`
          : undefined
      }
    >
      {canCancel && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(() => cancel({ loanId: request._id })).then(
              (ok) => ok && toast.success("Request cancelled"),
            )
          }
        >
          {request.status === "pending" ? "Cancel request" : "Cancel loan"}
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </LoanRow>
  );
}
