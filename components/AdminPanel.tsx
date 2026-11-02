"use client";

import { useMutation, usePaginatedQuery, useQuery, type PaginatedQueryItem } from "convex/react";
import Link from "next/link";
import { Fragment } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatRange } from "./format";
import { LoanRow } from "./LoanRow";
import { RelativeTime } from "./RelativeTime";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { useMe } from "./SignedInGate";
import { Badge, Button, Empty, ErrorText, PageHeader, Section, Skeleton } from "./common";
import { useRunner } from "./useRunner";

type Lender = PaginatedQueryItem<typeof api.admin.listLenders>;
type AuditEntry = PaginatedQueryItem<typeof api.admin.listAuditLog>;

export function AdminPanel() {
  const me = useMe();
  if (me.role !== "admin") {
    // Convex refuses the admin queries for users anyway (RULE-003).
    return <Empty>Only admins can see this page.</Empty>;
  }
  return (
    <>
      <PageHeader title="Admin" />
      <Summary />
      <p className="mb-6 text-sm text-stone-600">
        To remove a listing, use its Remove button in{" "}
        <Link href="/tools" className="underline">
          All tools
        </Link>
        .
      </p>
      <FailedAutomations />
      <Lenders />
      <Loans status="approved" title="Current loans" empty="No current loans." />
      <Loans status="returned" title="Returned loans" empty="No returned loans yet." />
      <AuditLog />
    </>
  );
}

/** "No overdue loans", "1 overdue loan", "3 overdue loans" or "99+ overdue loans". */
function counted(count: number, one: string, many: string) {
  if (count === 0) {
    return `No ${many}`;
  }
  return `${count > 99 ? "99+" : count} ${count === 1 ? one : many}`;
}

/**
 * What needs attention, above the lists that show it: overdue loans
 * (RULE-013), failed automations and deliveries being retried (RULE-018).
 */
function Summary() {
  const summary = useQuery(api.admin.summary);
  if (summary === undefined) {
    // Holds the line's height, so the page doesn't move when it arrives.
    return <p className="mb-2 text-sm">&nbsp;</p>;
  }
  const parts = [
    {
      count: summary.overdueLoans,
      one: "overdue loan",
      many: "overdue loans",
      tone: "text-red-700",
    },
    {
      count: summary.failedAutomations,
      one: "failed automation",
      many: "failed automations",
      tone: "text-red-700",
    },
    {
      count: summary.retryingDeliveries,
      one: "delivery retrying",
      many: "deliveries retrying",
      tone: "text-amber-800",
    },
  ];
  return (
    <p className="mb-2 flex flex-wrap gap-x-2 text-sm text-stone-600">
      {parts.map(({ count, one, many, tone }, index) => (
        <Fragment key={many}>
          {index > 0 && (
            <span aria-hidden className="text-stone-400">
              ·
            </span>
          )}
          <span className={count > 0 ? `font-medium ${tone}` : undefined}>
            {counted(count, one, many)}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/** Admin powers used on someone else, and role changes, newest first (RULE-019). */
function AuditLog() {
  const {
    results: entries,
    status,
    loadMore,
  } = usePaginatedQuery(api.admin.listAuditLog, {}, { initialNumItems: PAGE_SIZE });
  return (
    <Section title="Audit log">
      {status === "LoadingFirstPage" ? (
        <Skeleton count={2} itemHeight="h-[46px]" lines={1} />
      ) : entries.length === 0 && status === "Exhausted" ? (
        <Empty>No admin actions yet.</Empty>
      ) : (
        <ul className="grid gap-2">
          {entries.map((entry) => (
            <li
              key={entry._id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg border border-stone-200 bg-white px-4 py-3 text-sm"
            >
              <span className="text-stone-700">{describeAuditEntry(entry)}</span>
              <span className="text-stone-500">
                <RelativeTime at={entry.at} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </Section>
  );
}

function describeAuditEntry(entry: AuditEntry) {
  const actor = entry.byOperator ? "An operator" : (entry.actorFirstName ?? "An admin");
  const target = entry.targetFirstName ?? "a user";
  switch (entry.action) {
    case "listing_removed":
      return `${actor} removed ${target}'s listing “${entry.toolName ?? "a tool"}”`;
    case "trusted_lender_marked":
      return `${actor} marked ${target} as Trusted Lender`;
    case "trusted_lender_unmarked":
      return `${actor} removed ${target}'s Trusted Lender mark`;
    case "made_admin":
      return `${actor} made ${target} an admin`;
    case "made_user":
      return `${actor} removed ${target}'s admin role`;
    case "delivery_retried":
      return `${actor} retried a failed email to ${target} about “${entry.toolName ?? "a tool"}”`;
  }
}

function Lenders() {
  const {
    results: lenders,
    status,
    loadMore,
  } = usePaginatedQuery(api.admin.listLenders, {}, { initialNumItems: PAGE_SIZE });
  return (
    <Section title="Lenders">
      {status === "LoadingFirstPage" ? (
        <Skeleton itemHeight="h-[72px]" />
      ) : lenders.length === 0 && status === "Exhausted" ? (
        <Empty>Nobody has listed a tool yet.</Empty>
      ) : (
        <ul className="grid gap-2">
          {lenders.map((lender) => (
            <LenderRow key={lender._id} lender={lender} />
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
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
            void run(() => setTrustedLender({ userId: lender._id, trusted: !lender.trustedLender }))
          }
        >
          {lender.trustedLender ? "Remove Trusted Lender" : "Mark Trusted Lender"}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </li>
  );
}

/** One kind of loan, current or returned, newest first. */
function Loans({
  status: loanStatus,
  title,
  empty,
}: {
  status: "approved" | "returned";
  title: string;
  empty: string;
}) {
  const {
    results: loans,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.admin.listLoans,
    { status: loanStatus },
    { initialNumItems: PAGE_SIZE },
  );
  return (
    <Section title={title}>
      {status === "LoadingFirstPage" ? (
        <Skeleton count={2} itemHeight="h-[74px]" />
      ) : loans.length === 0 && status === "Exhausted" ? (
        <Empty>{empty}</Empty>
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
      <ShowMore status={status} loadMore={loadMore} />
    </Section>
  );
}

/** Deliveries to n8n that failed or are being retried, and failed n8n runs (RULE-018). */
/** Sends a failed delivery again, from its first attempt (RULE-018). */
function RetryDelivery({ outboxId }: { outboxId: Id<"outbox"> }) {
  const retry = useMutation(api.admin.retryDelivery);
  const { run, pending, error } = useRunner();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => void run(() => retry({ outboxId }))}
      >
        Retry
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function FailedAutomations() {
  const failures = useQuery(api.admin.listFailedAutomations, {});
  return (
    <Section title="Failed automations">
      {failures === undefined ? (
        <Skeleton count={1} itemHeight="h-[74px]" />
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
                <span className="text-stone-500">
                  <RelativeTime at={failure.at} />
                </span>
              </div>
              <p className="mt-1 text-stone-700">
                {failure.summary}
                {failure.dates && ` (${formatRange(failure.dates)})`}
              </p>
              {failure.error && (
                <p className="mt-0.5 text-stone-500">
                  Last error: {failure.error} · attempt {failure.attempts}
                  {failure.nextAttemptAt && (
                    <>
                      {" · next try "}
                      <RelativeTime at={failure.nextAttemptAt} />
                    </>
                  )}
                </p>
              )}
              {failure.source === "delivery" && failure.state === "failed" && (
                // A delivery's ID is its outbox row's.
                <RetryDelivery outboxId={failure._id as Id<"outbox">} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
