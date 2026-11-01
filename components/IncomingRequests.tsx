"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { LoanRow } from "./LoanRow";
import { Button, Empty, ErrorText, Loading, PageHeader, Section } from "./ui";
import { useRunner } from "./useRunner";

type Request = FunctionReturnType<typeof api.loans.listIncoming>[number];

export function IncomingRequests() {
  const requests = useQuery(api.loans.listIncoming, {});
  if (requests === undefined) {
    return <Loading />;
  }
  const groups = [
    { title: "Waiting for you", items: requests.filter((r) => r.status === "pending") },
    { title: "Loans", items: requests.filter((r) => r.status === "approved") },
    {
      title: "Past",
      items: requests.filter((r) => ["declined", "cancelled", "returned"].includes(r.status)),
    },
  ];
  return (
    <>
      <PageHeader title="Incoming requests" />
      {requests.length === 0 ? (
        <Empty>Nobody has asked to borrow your tools yet.</Empty>
      ) : (
        groups.map(
          ({ title, items }) =>
            items.length > 0 && (
              <Section key={title} title={title}>
                <ul className="grid gap-2">
                  {items.map((request) => (
                    <IncomingRow key={request._id} request={request} />
                  ))}
                </ul>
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
