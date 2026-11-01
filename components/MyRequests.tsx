"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { todayUtc } from "@/convex/lib/dates";
import { LoanRow } from "./LoanRow";
import { Button, Empty, ErrorText, Loading, PageHeader, Section } from "./ui";
import { useRunner } from "./useRunner";

type Request = FunctionReturnType<typeof api.loans.listMine>[number];

export function MyRequests() {
  const requests = useQuery(api.loans.listMine, {});
  if (requests === undefined) {
    return <Loading />;
  }
  const groups = [
    { title: "Waiting for the lender", items: requests.filter((r) => r.status === "pending") },
    { title: "Approved", items: requests.filter((r) => r.status === "approved") },
    {
      title: "Past",
      items: requests.filter((r) => ["declined", "cancelled", "returned"].includes(r.status)),
    },
  ];
  return (
    <>
      <PageHeader title="My requests" />
      {requests.length === 0 ? (
        <Empty>You haven&apos;t asked to borrow anything yet.</Empty>
      ) : (
        groups.map(
          ({ title, items }) =>
            items.length > 0 && (
              <Section key={title} title={title}>
                <ul className="grid gap-2">
                  {items.map((request) => (
                    <MyRequestRow key={request._id} request={request} />
                  ))}
                </ul>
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
    <LoanRow loan={request} party={`from ${request.lenderFirstName ?? "a neighbor"}`}>
      {canCancel && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => void run(() => cancel({ loanId: request._id }))}
        >
          {request.status === "pending" ? "Cancel request" : "Cancel loan"}
        </Button>
      )}
      <ErrorText>{error}</ErrorText>
    </LoanRow>
  );
}
