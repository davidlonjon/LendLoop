"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { LoanRow } from "./LoanRow";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { Button, ButtonLink, Empty, ErrorText, PageHeader, Section, Skeleton } from "./common";
import { useRunner } from "./useRunner";

type Request = PaginatedQueryItem<typeof api.loans.listIncoming>;

export function IncomingRequests() {
  // One paginated list per group, each with its own Show more.
  const overdue = usePaginatedQuery(
    api.loans.listIncoming,
    { group: "overdue" },
    { initialNumItems: PAGE_SIZE },
  );
  const pending = usePaginatedQuery(
    api.loans.listIncoming,
    { group: "pending" },
    { initialNumItems: PAGE_SIZE },
  );
  const approved = usePaginatedQuery(
    api.loans.listIncoming,
    { group: "approved" },
    { initialNumItems: PAGE_SIZE },
  );
  const past = usePaginatedQuery(
    api.loans.listIncoming,
    { group: "past" },
    { initialNumItems: PAGE_SIZE },
  );
  // Overdue loans first: they need something done (RULE-013).
  const groups = [
    { title: "Overdue", list: overdue },
    { title: "Waiting for you", list: pending },
    { title: "Loans", list: approved },
    { title: "Past", list: past },
  ];
  const loading = groups.some(({ list }) => list.status === "LoadingFirstPage");
  const none = groups.every(({ list }) => list.results.length === 0 && list.status === "Exhausted");
  return (
    <>
      <PageHeader title="Incoming requests" />
      {loading ? (
        <Skeleton heading itemHeight="h-[74px]" />
      ) : none ? (
        <Empty action={<ButtonLink href="/listings">List a tool</ButtonLink>}>
          Nobody has asked to borrow your tools yet. Requests for the tools you list show here.
        </Empty>
      ) : (
        groups.map(
          ({ title, list }) =>
            (list.results.length > 0 || list.status === "CanLoadMore") && (
              <Section key={title} title={title}>
                <ul className="grid gap-2">
                  {list.results.map((request) => (
                    <IncomingRow key={request._id} request={request} />
                  ))}
                </ul>
                <ShowMore status={list.status} loadMore={list.loadMore} />
              </Section>
            ),
        )
      )}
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

  return (
    <LoanRow loan={request} party={`asked by ${request.borrowerFirstName ?? "a neighbor"}`}>
      {request.status === "pending" &&
        (request.startDate < today ? (
          // RULE-010: too late to approve once the start date has passed.
          <span className="text-sm text-stone-500">Start date passed</span>
        ) : request.toolOverdue ? (
          // RULE-010: not until the tool is back from its overdue loan.
          <span className="text-sm text-stone-500">Not returned from its last loan yet</span>
        ) : (
          <Button disabled={pending} onClick={() => void run(() => approve({ loanId }))}>
            Approve
          </Button>
        ))}
      {request.status === "pending" && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => void run(() => decline({ loanId }))}
        >
          Decline
        </Button>
      )}
      {/* RULE-012: only once the loan has started. */}
      {request.status === "approved" && request.startDate <= today && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => void run(() => markReturned({ loanId }))}
        >
          Mark returned
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </LoanRow>
  );
}
