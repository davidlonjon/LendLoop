"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeft, CalendarDays, CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import {
  addDays,
  daysIncluded,
  firstOverlap,
  MAX_DAYS_AHEAD,
  MAX_LOAN_DAYS,
  requestDatesProblem,
  todayUtc,
} from "@/convex/lib/dates";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { ButtonLink, Empty, ErrorText } from "./common";
import { dateToDay, dayToDate, formatRange } from "./format";
import { Initial, TrustedLenderBadge } from "./Person";
import { RemoveListingButton } from "./RemoveListingButton";
import { useMe } from "./SignedInGate";
import { ToolPhoto } from "./ToolPhoto";
import { useRunner } from "./useRunner";

type Tool = NonNullable<FunctionReturnType<typeof api.tools.get>>;

/** A tool's own page: what it is, who lends it, and a booking card. */
export function ToolDetails({ toolId }: { toolId: string }) {
  const me = useMe();
  const tool = useQuery(api.tools.get, { toolId });
  // The tab's title names the tool, once it has loaded.
  const name = tool?.name;
  useEffect(() => {
    if (name) document.title = `${name} · LendLoop`;
  }, [name]);

  if (tool === undefined) {
    return (
      <div role="status" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <span className="sr-only">Loading…</span>
        <div aria-hidden className="aspect-[16/10] animate-pulse rounded-3xl bg-muted" />
        <div aria-hidden className="h-[480px] animate-pulse rounded-3xl border bg-card" />
      </div>
    );
  }
  if (tool === null) {
    return (
      <Empty action={<ButtonLink href="/tools">Browse all tools</ButtonLink>}>
        This tool is no longer listed.
      </Empty>
    );
  }
  const lender = tool.ownerFirstName ?? "Its lender";

  return (
    <>
      <Link
        href="/tools"
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        All tools
      </Link>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="relative overflow-hidden rounded-3xl">
            <ToolPhoto
              category={tool.category}
              src={tool.photoUrl}
              alt={`Photo of the ${tool.name}`}
              className="aspect-[16/10] w-full"
              iconClassName="size-20"
            />
            <AvailabilityBadge
              availableToday={tool.availableToday}
              overdue={tool.overdue}
              className="absolute top-4 left-4"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{tool.name}</h1>
            <p className="text-[15px] text-muted-foreground">
              {tool.category} · {tool.condition}
            </p>
          </div>
          <p className="text-base leading-relaxed">{tool.description}</p>
          <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <Initial
              name={tool.isMine ? me.firstName : tool.ownerFirstName}
              className="size-11 text-base"
            />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{tool.isMine ? "Your listing" : `Lent by ${lender}`}</p>
              {tool.ownerTrustedLender && <TrustedLenderBadge />}
            </div>
          </div>
          {me.role === "admin" && !tool.isMine && (
            <div>
              <RemoveListingButton toolId={tool._id} label="Remove listing (admin)" quiet />
            </div>
          )}
        </div>
        <section
          aria-label="Borrow it"
          className="rounded-3xl border bg-card p-5 shadow-sm lg:sticky lg:top-24"
        >
          <BookingCard tool={tool} lender={lender} />
        </section>
      </div>
    </>
  );
}

function BookingCard({ tool, lender }: { tool: Tool; lender: string }) {
  if (tool.isMine) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">Your listing</h2>
        <BookedList tool={tool} />
        <ButtonLink href="/listings" variant="secondary">
          Edit it in My listings
        </ButtonLink>
      </div>
    );
  }
  if (tool.overdue) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Not available for now</h2>
        <p className="flex items-start gap-2 text-[15px] text-danger-soft-foreground">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          Not returned from its last loan yet, so it can&apos;t be requested until {lender} marks it
          returned.
        </p>
      </div>
    );
  }
  return <RequestForm tool={tool} lender={lender} />;
}

function BookedList({ tool }: { tool: Tool }) {
  if (tool.booked.length === 0) {
    return <p className="text-sm text-muted-foreground">No bookings ahead.</p>;
  }
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
      Booked: {tool.booked.map(formatRange).join(", ")}
    </p>
  );
}

/**
 * Pick the days on a calendar where booked days can't be picked, then send.
 * The dates are checked as they are picked; Convex checks them again
 * (RULE-009).
 */
function RequestForm({ tool, lender }: { tool: Tool; lender: string }) {
  const request = useMutation(api.loans.request);
  const { run, pending, error } = useRunner();
  const today = todayUtc();
  const todayDate = dayToDate(today);
  // The last day a loan can end on (RULE-009). Other dates outside the
  // booking window can be picked, and the check below says why they can't be
  // requested.
  const lastDate = dayToDate(addDays(today, MAX_DAYS_AHEAD + MAX_LOAN_DAYS - 1));
  const booked = tool.booked.map((range) => ({
    from: dayToDate(range.startDate),
    to: dayToDate(range.endDate),
  }));
  const todayFree = firstOverlap({ startDate: today, endDate: today }, tool.booked) === null;
  const [range, setRange] = useState<DateRange | undefined>(
    todayFree ? { from: todayDate, to: todayDate } : undefined,
  );
  const [sent, setSent] = useState(false);

  const dates = range?.from
    ? { startDate: dateToDay(range.from), endDate: dateToDay(range.to ?? range.from) }
    : null;
  const clash = dates && firstOverlap(dates, tool.booked);
  const problem = !dates
    ? "Choose the days you need on the calendar."
    : (requestDatesProblem(dates, today) ??
      (clash && `Those dates overlap a booking, ${formatRange(clash)}.`));
  const days = dates && !problem ? daysIncluded(dates) : 0;

  if (sent && dates) {
    return (
      <div className="flex flex-col items-start gap-3" role="status">
        <CircleCheck className="size-8 text-primary" aria-hidden />
        <h2 className="text-lg font-bold">Request sent</h2>
        <p className="text-[15px] text-muted-foreground">
          {formatRange(dates)}. {lender} will be emailed and can approve or decline it.
        </p>
        <ButtonLink href="/requests">Follow it in My requests</ButtonLink>
      </div>
    );
  }

  async function send() {
    if (!dates || problem) return;
    if (await run(() => request({ toolId: tool._id, ...dates }))) {
      setSent(true);
      toast.success("Request sent", { description: `${lender} can now approve it.` });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-bold">Choose your dates</h2>
        <p className="text-sm text-muted-foreground">Both days are included.</p>
      </div>
      <Calendar
        mode="range"
        selected={range}
        onSelect={setRange}
        disabled={[{ before: todayDate }, { after: lastDate }, ...booked]}
        excludeDisabled
        // Today as Convex counts it, in UTC, so the day marked "today" is
        // the first that can be picked, wherever the browser is.
        today={todayDate}
        weekStartsOn={1}
        defaultMonth={range?.from ?? todayDate}
        endMonth={lastDate}
        modifiers={{ booked }}
        modifiersClassNames={{ booked: "[&>button]:line-through" }}
        // "Monday 26 October 2026, booked": the spoken name holds the day's
        // number as it is shown (WCAG 2.5.3).
        labels={{
          labelDayButton: (date, modifiers) =>
            [
              date.toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              }),
              modifiers.today && "today",
              modifiers.booked && "booked",
              modifiers.selected && "selected",
            ]
              .filter(Boolean)
              .join(", "),
        }}
        className="w-full bg-transparent p-0"
        classNames={{ root: "w-full" }}
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full bg-primary" />
          Your dates
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="text-[11px] line-through">
            12
          </span>
          Booked
        </span>
      </div>
      <div className="border-t pt-4" aria-live="polite">
        {problem ? (
          <p className="text-sm font-medium text-danger-soft-foreground">{problem}</p>
        ) : (
          dates && (
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-bold">{formatRange(dates)}</span>
              <span className="text-sm text-muted-foreground">
                {days === 1 ? "1 day" : `${days} days`}
              </span>
            </p>
          )
        )}
      </div>
      <Button size="lg" disabled={pending || problem !== null} onClick={() => void send()}>
        Send request
      </Button>
      <ErrorText>{error}</ErrorText>
      <p className="text-xs text-muted-foreground">
        {lender} approves or declines. You can cancel until the loan starts.
      </p>
    </div>
  );
}
