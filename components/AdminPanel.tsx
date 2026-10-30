"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { timeAgo } from "./format";
import { LoanRow } from "./LoanRow";
import { useMe } from "./SignedInGate";
import { Badge, Button, Empty, ErrorText, Loading, PageHeader, Section } from "./ui";
import { useRunner } from "./useRunner";

type Lender = FunctionReturnType<typeof api.admin.listLenders>[number];

export function AdminPanel() {
  const me = useMe();
  if (me.role !== "admin") {
    // Convex refuses the admin queries for users anyway (RULE-003).
    return <Empty>Only admins can see this page.</Empty>;
  }
  return (
    <>
      <PageHeader title="Admin" />
      <p className="mb-6 text-sm text-stone-600">
        To remove a listing, use its Remove button in{" "}
        <Link href="/tools" className="underline">
          All tools
        </Link>
        .
      </p>
      <FailedAutomations />
      <Lenders />
      <AllLoans />
    </>
  );
}

function Lenders() {
  const lenders = useQuery(api.admin.listLenders, {});
  return (
    <Section title="Lenders">
      {lenders === undefined ? (
        <Loading />
      ) : lenders.length === 0 ? (
        <Empty>Nobody has listed a tool yet.</Empty>
      ) : (
        <ul className="grid gap-2">
          {lenders.map((lender) => (
            <LenderRow key={lender._id} lender={lender} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function LenderRow({ lender }: { lender: Lender }) {
  const setTrustedLender = useMutation(api.admin.setTrustedLender);
  const { run, pending, error } = useRunner();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{lender.firstName ?? lender.email}</span>
          {lender.trustedLender && <Badge tone="blue">Trusted Lender</Badge>}
        </div>
        <p className="mt-0.5 text-sm text-stone-600">
          {lender.email} · {lender.activeListings} active{" "}
          {lender.activeListings === 1 ? "listing" : "listings"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run(() => setTrustedLender({ userId: lender._id, trusted: !lender.trustedLender }))
          }
        >
          {lender.trustedLender ? "Remove Trusted Lender" : "Mark Trusted Lender"}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </li>
  );
}

function AllLoans() {
  const loans = useQuery(api.admin.listLoans, {});
  return (
    <Section title="All loans">
      {loans === undefined ? (
        <Loading />
      ) : loans.length === 0 ? (
        <Empty>No loans yet.</Empty>
      ) : (
        <ul className="grid gap-2">
          {loans.map((loan) => (
            <LoanRow
              key={loan._id}
              loan={loan}
              party={`${loan.lenderFirstName ?? "A neighbor"} lent to ${loan.borrowerFirstName ?? "a neighbor"}`}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Deliveries to n8n that failed or are being retried, and failed n8n runs (RULE-018). */
function FailedAutomations() {
  const failures = useQuery(api.admin.listFailedAutomations, {});
  return (
    <Section title="Failed automations">
      {failures === undefined ? (
        <Loading />
      ) : failures.length === 0 ? (
        <Empty>Nothing has failed.</Empty>
      ) : (
        <ul className="grid gap-2">
          {failures.map((failure) => (
            <li
              key={failure._id}
              className="rounded-lg border border-stone-200 bg-white px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                {failure.state === "failed" ? (
                  <Badge tone="red">Failed</Badge>
                ) : (
                  <Badge tone="amber">Retrying</Badge>
                )}
                <span className="font-medium">
                  {failure.source === "delivery" ? "Convex to n8n" : "n8n run"}
                </span>
                <span className="text-stone-500">{timeAgo(failure.at)}</span>
              </div>
              <p className="mt-1 text-stone-700">{failure.summary}</p>
              {failure.error && (
                <p className="mt-0.5 text-stone-500">
                  Last error: {failure.error} · attempt {failure.attempts}
                  {failure.nextAttemptAt && ` · next try ${timeAgo(failure.nextAttemptAt)}`}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
