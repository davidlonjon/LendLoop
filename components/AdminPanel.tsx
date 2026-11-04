"use client";

import { useMutation, usePaginatedQuery, useQuery, type PaginatedQueryItem } from "convex/react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, ErrorText, PageHeader, Skeleton } from "./common";
import { formatRange } from "./format";
import { LoanRow } from "./LoanRow";
import { Initial, TrustedLenderBadge } from "./Person";
import { RelativeTime } from "./RelativeTime";
import { firstPage, ShowMore } from "./ShowMore";
import { useMe } from "./SignedInGate";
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
      <PageHeader
        title="Admin"
        description="Loans, lenders and automations across the neighborhood. To remove a listing, open it from All tools."
      />
      <Summary />
      <Tabs defaultValue="loans" className="mt-8 gap-6">
        <TabsList variant="line" className="w-full justify-start gap-2 overflow-x-auto border-b">
          <TabsTrigger value="loans" className="flex-none px-3 text-[15px]">
            Loans
          </TabsTrigger>
          <TabsTrigger value="lenders" className="flex-none px-3 text-[15px]">
            Lenders
          </TabsTrigger>
          <TabsTrigger value="automations" className="flex-none px-3 text-[15px]">
            Automations
          </TabsTrigger>
          <TabsTrigger value="audit" className="flex-none px-3 text-[15px]">
            Audit log
          </TabsTrigger>
        </TabsList>
        <TabsContent value="loans">
          <Loans />
        </TabsContent>
        <TabsContent value="lenders">
          <Lenders />
        </TabsContent>
        <TabsContent value="automations">
          <FailedAutomations />
        </TabsContent>
        <TabsContent value="audit">
          <AuditLog />
        </TabsContent>
      </Tabs>
    </>
  );
}

/**
 * What needs attention, as three counts: overdue loans (RULE-013), failed
 * automations and deliveries being retried (RULE-018).
 */
function Summary() {
  const summary = useQuery(api.admin.summary);
  const cards = [
    {
      label: "Overdue loans",
      count: summary?.overdueLoans,
      hint: "Approved, and past their end date",
      alert: "text-danger-soft-foreground",
    },
    {
      label: "Failed automations",
      count: summary?.failedAutomations,
      hint: "Deliveries and n8n runs, under Automations",
      alert: "text-danger-soft-foreground",
    },
    {
      label: "Deliveries retrying",
      count: summary?.retryingDeliveries,
      hint: "Emails Convex is still trying to send",
      alert: "text-warning-soft-foreground",
    },
  ];
  return (
    <div className="grid grid-cols-3 gap-3 sm:gap-4">
      {cards.map(({ label, count, hint, alert }) => (
        <div
          key={label}
          className={cn(
            "flex flex-col gap-1 rounded-2xl border bg-card p-3 sm:p-5",
            count && "border-destructive/30",
          )}
        >
          <span className="text-xs font-semibold text-muted-foreground sm:text-sm">{label}</span>
          {/* Holds its height while loading, so the page doesn't move. */}
          <span
            className={cn(
              "text-3xl font-extrabold tracking-tight sm:text-4xl",
              count ? alert : undefined,
            )}
          >
            {count === undefined ? (
              <span className="text-muted">–</span>
            ) : count > 99 ? (
              "99+"
            ) : (
              count
            )}
          </span>
          <span className="hidden text-xs text-muted-foreground sm:block">{hint}</span>
        </div>
      ))}
    </div>
  );
}

/** Current loans (overdue included) or returned ones, newest first. */
function Loans() {
  const [kind, setKind] = useState<"approved" | "returned">("approved");
  const {
    results: loans,
    status,
    loadMore,
  } = usePaginatedQuery(api.admin.listLoans, { status: kind }, firstPage);
  return (
    <>
      <div className="mb-4 inline-flex rounded-full bg-secondary p-1">
        {(
          [
            ["approved", "Current"],
            ["returned", "Returned"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "h-9 cursor-pointer rounded-full px-4 text-sm font-semibold text-muted-foreground",
              kind === value && "bg-card text-foreground shadow-sm",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {status === "LoadingFirstPage" ? (
        <Skeleton itemHeight="h-[114px]" />
      ) : loans.length === 0 && status === "Exhausted" ? (
        <Empty>{kind === "approved" ? "No current loans." : "No returned loans yet."}</Empty>
      ) : (
        <ul className="grid gap-3">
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
    </>
  );
}

function Lenders() {
  const {
    results: lenders,
    status,
    loadMore,
  } = usePaginatedQuery(api.admin.listLenders, {}, firstPage);
  return (
    <>
      {status === "LoadingFirstPage" ? (
        <Skeleton itemHeight="h-[78px]" />
      ) : lenders.length === 0 && status === "Exhausted" ? (
        <Empty>Nobody has listed a tool yet.</Empty>
      ) : (
        <ul className="grid gap-3">
          {lenders.map((lender) => (
            <LenderRow key={lender._id} lender={lender} />
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}

function LenderRow({ lender }: { lender: Lender }) {
  const setTrustedLender = useMutation(api.admin.setTrustedLender);
  const { run, pending, error } = useRunner();
  const name = lender.firstName ?? lender.email;
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4">
      <Initial name={name} className="size-11 text-base" />
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{name}</span>
          {lender.trustedLender && <TrustedLenderBadge />}
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {lender.email} · {lender.activeListings} active{" "}
          {lender.activeListings === 1 ? "listing" : "listings"}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            void run(() =>
              setTrustedLender({ userId: lender._id, trusted: !lender.trustedLender }),
            ).then(
              (ok) =>
                ok &&
                toast.success(
                  lender.trustedLender
                    ? `${name} is no longer a Trusted Lender`
                    : `${name} is now a Trusted Lender`,
                ),
            )
          }
        >
          {lender.trustedLender ? "Remove Trusted Lender" : "Mark Trusted Lender"}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </li>
  );
}

/** Deliveries to n8n that failed or are being retried, and failed n8n runs (RULE-018). */
function FailedAutomations() {
  const failures = useQuery(api.admin.listFailedAutomations, {});
  if (failures === undefined) {
    return <Skeleton count={1} itemHeight="h-[96px]" />;
  }
  if (failures.length === 0) {
    return <Empty>Nothing has failed. Every email went out.</Empty>;
  }
  return (
    <ul className="grid gap-3">
      {failures.map((failure) => (
        <li
          key={failure._id}
          className="flex flex-col gap-2 rounded-2xl border bg-card p-4 text-sm"
        >
          <div className="flex flex-wrap items-center gap-2">
            {failure.state === "failed" ? (
              <Badge variant="danger">Failed</Badge>
            ) : (
              <Badge variant="warning">Retrying</Badge>
            )}
            <span className="font-semibold">
              {failure.source === "delivery" ? "Convex to n8n" : "n8n run"}
            </span>
            <span className="text-muted-foreground">
              <RelativeTime at={failure.at} />
            </span>
          </div>
          <p className="text-[15px]">
            {failure.summary}
            {failure.dates && ` (${formatRange(failure.dates)})`}
          </p>
          {failure.error && (
            <p className="flex items-start gap-1.5 text-muted-foreground">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Last error: {failure.error} · attempt {failure.attempts}
                {failure.nextAttemptAt && (
                  <>
                    {" · next try "}
                    <RelativeTime at={failure.nextAttemptAt} />
                  </>
                )}
              </span>
            </p>
          )}
          {failure.source === "delivery" && failure.state === "failed" && (
            // A delivery's ID is its outbox row's.
            <RetryDelivery outboxId={failure._id as Id<"outbox">} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Sends a failed delivery again, from its first attempt (RULE-018). */
function RetryDelivery({ outboxId }: { outboxId: Id<"outbox"> }) {
  const retry = useMutation(api.admin.retryDelivery);
  const { run, pending, error } = useRunner();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          void run(() => retry({ outboxId })).then((ok) => ok && toast.success("Sending it again"))
        }
      >
        <RotateCw aria-hidden />
        Retry
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Admin powers used on someone else, and role changes, newest first (RULE-019). */
function AuditLog() {
  const {
    results: entries,
    status,
    loadMore,
  } = usePaginatedQuery(api.admin.listAuditLog, {}, firstPage);
  return (
    <>
      {status === "LoadingFirstPage" ? (
        <Skeleton count={2} itemHeight="h-[54px]" lines={1} />
      ) : entries.length === 0 && status === "Exhausted" ? (
        <Empty>No admin actions yet.</Empty>
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {entries.map((entry) => (
            <li
              key={entry._id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3.5 text-sm"
            >
              <span>{describeAuditEntry(entry)}</span>
              <span className="text-muted-foreground">
                <RelativeTime at={entry.at} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </>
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
