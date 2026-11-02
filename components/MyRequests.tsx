"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { formatDate } from "./format";
import { LoanRow } from "./LoanRow";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { Button, ButtonLink, Empty, ErrorText, PageHeader, Section, Skeleton } from "./common";
import { useRunner } from "./useRunner";
import { toast } from "sonner";

type Request = PaginatedQueryItem<typeof api.loans.listMine>;

export function MyRequests() {
  // One paginated list per group, each with its own Show more.
  const overdue = usePaginatedQuery(
    api.loans.listMine,
    { group: "overdue" },
    { initialNumItems: PAGE_SIZE },
  );
  const pending = usePaginatedQuery(
    api.loans.listMine,
    { group: "pending" },
    { initialNumItems: PAGE_SIZE },
  );
  const approved = usePaginatedQuery(
    api.loans.listMine,
    { group: "approved" },
    { initialNumItems: PAGE_SIZE },
  );
  const past = usePaginatedQuery(
    api.loans.listMine,
    { group: "past" },
    { initialNumItems: PAGE_SIZE },
  );
  // Overdue loans first: they need something done (RULE-013).
  const groups = [
    { title: "Overdue", list: overdue },
    { title: "Waiting for the lender", list: pending },
    { title: "Approved", list: approved },
    { title: "Past", list: past },
  ];
  const loading = groups.some(({ list }) => list.status === "LoadingFirstPage");
  const none = groups.every(({ list }) => list.results.length === 0 && list.status === "Exhausted");
  return (
    <>
      <PageHeader
        title="My requests"
        description="What you've asked to borrow, and where each request stands."
      />
      {loading ? (
        <Skeleton heading itemHeight="h-[114px]" />
      ) : none ? (
        <Empty action={<ButtonLink href="/tools">Browse all tools</ButtonLink>}>
          You haven&apos;t asked to borrow anything yet.
        </Empty>
      ) : (
        groups.map(
          ({ title, list }) =>
            (list.results.length > 0 || list.status === "CanLoadMore") && (
              <Section key={title} title={title}>
                <ul className="grid gap-3">
                  {list.results.map((request) => (
                    <MyRequestRow key={request._id} request={request} />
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
          variant="secondary"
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
