"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { daysIncluded, firstOverlap, requestDatesProblem, todayUtc } from "@/convex/lib/dates";
import { CATEGORIES, type Category } from "@/convex/lib/model";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { formatRange } from "./format";
import { RemoveListingButton } from "./RemoveListingButton";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { useMe } from "./SignedInGate";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorText,
  ButtonLink,
  Field,
  focusOnMount,
  inputStyles,
  PageHeader,
  Skeleton,
} from "./common";
import { useDisclosure } from "./useDisclosure";
import { useRunner } from "./useRunner";

type Tool = PaginatedQueryItem<typeof api.tools.listAll>;

/** The value, once it has stopped changing for a moment, such as while typing. */
function useSettled<T>(value: T, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export function AllTools() {
  const me = useMe();
  const [category, setCategory] = useState<Category | "">("");
  const [searchText, setSearchText] = useState("");
  const [availableToday, setAvailableToday] = useState(false);
  // Searches once typing pauses, not on every key.
  const search = useSettled(searchText.trim());
  const {
    results: tools,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.tools.listAll,
    {
      ...(category && { category }),
      ...(search && { search }),
      ...(availableToday && { availableToday }),
    },
    { initialNumItems: PAGE_SIZE },
  );
  const filtered = searchText.trim() !== "" || availableToday || category !== "";
  const clearFilters = () => {
    setSearchText("");
    setAvailableToday(false);
    setCategory("");
  };
  const empty =
    search || availableToday
      ? "No tools match. Try other words, or clear the filters."
      : category
        ? `No tools in ${category} yet.`
        : "No tools are listed yet.";

  return (
    <>
      <PageHeader title="All tools">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-sm text-stone-600">
            Search
            <input
              type="search"
              name="search"
              placeholder="Tool name"
              autoComplete="off"
              className={`${inputStyles} w-40`}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-600">
            Category
            <select
              name="category"
              className={`${inputStyles} w-auto`}
              value={category}
              onChange={(e) => setCategory(e.target.value as Category | "")}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              name="availableToday"
              className="size-4 accent-emerald-700"
              checked={availableToday}
              onChange={(e) => setAvailableToday(e.target.checked)}
            />
            Available today
          </label>
        </div>
      </PageHeader>
      {status === "LoadingFirstPage" ? (
        <Skeleton count={4} layout="grid gap-3 md:grid-cols-2" itemHeight="h-[200px]" />
      ) : tools.length === 0 && status === "Exhausted" ? (
        <Empty
          action={
            filtered ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <ButtonLink href="/listings">List a tool</ButtonLink>
            )
          }
        >
          {empty}
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {tools.map((tool) => (
            <li key={tool._id}>
              <ToolCard tool={tool} isAdmin={me.role === "admin"} />
            </li>
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}

function ToolCard({ tool, isAdmin }: { tool: Tool; isAdmin: boolean }) {
  const { open: requesting, triggerRef, show, hide } = useDisclosure();
  return (
    <Card className="flex h-full flex-col gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{tool.name}</h2>
          <AvailabilityBadge availableToday={tool.availableToday} overdue={tool.overdue} />
        </div>
        <p className="mt-0.5 text-sm text-stone-500">
          {tool.category} · {tool.condition}
        </p>
        <p className="mt-2 text-sm text-stone-700">{tool.description}</p>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm text-stone-600">
        {tool.isMine ? "Your listing" : `Lent by ${tool.ownerFirstName ?? "a neighbor"}`}
        {tool.ownerTrustedLender && <Badge tone="blue">Trusted Lender</Badge>}
      </p>
      {tool.overdue && (
        <p className="text-sm text-stone-600">
          Not returned from its last loan yet, so it can&apos;t be requested for now.
        </p>
      )}
      {tool.booked.length > 0 && (
        <p className="text-sm text-stone-600">Booked: {tool.booked.map(formatRange).join(", ")}</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {!tool.isMine &&
          !tool.overdue &&
          (requesting ? (
            <RequestForm toolId={tool._id} booked={tool.booked} onClose={hide} />
          ) : (
            <Button ref={triggerRef} onClick={show}>
              Request to borrow
            </Button>
          ))}
        {isAdmin && !tool.isMine && (
          <RemoveListingButton toolId={tool._id} label="Remove (admin)" quiet />
        )}
      </div>
    </Card>
  );
}

type DateRange = { startDate: string; endDate: string };

/**
 * What is wrong with the dates so far, checked as they are typed, against the
 * tool's bookings already on the page. Convex checks everything again
 * (RULE-009).
 */
function datesProblem(dates: DateRange, booked: DateRange[], today: string) {
  if (!dates.startDate || !dates.endDate) {
    return "Choose a start date and an end date.";
  }
  const problem = requestDatesProblem(dates, today);
  if (problem !== null) {
    return problem;
  }
  const clash = firstOverlap(dates, booked);
  return clash && `Those dates overlap a booking, ${formatRange(clash)}.`;
}

function RequestForm({
  toolId,
  booked,
  onClose,
}: {
  toolId: Id<"tools">;
  booked: DateRange[];
  onClose: () => void;
}) {
  const request = useMutation(api.loans.request);
  const today = todayUtc();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [sent, setSent] = useState(false);
  const { run, pending, error } = useRunner();
  const hintId = useId();
  const problem = datesProblem({ startDate, endDate }, booked, today);
  const days = problem ? 0 : daysIncluded({ startDate, endDate });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => request({ toolId, startDate, endDate }))) {
      setSent(true);
    }
  }

  if (sent) {
    // Focused, since the button that was pressed is gone, and announced.
    return (
      <p ref={focusOnMount} tabIndex={-1} role="status" className="text-sm text-emerald-800">
        Request sent. Follow it in{" "}
        <Link href="/requests" className="underline">
          My requests
        </Link>
        .
      </p>
    );
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="flex w-full flex-wrap items-end gap-2"
    >
      <Field label="From">
        <input
          ref={focusOnMount}
          type="date"
          name="startDate"
          className={inputStyles}
          min={today}
          value={startDate}
          required
          aria-describedby={hintId}
          aria-invalid={problem !== null}
          onChange={(e) => {
            setStartDate(e.target.value);
            if (endDate < e.target.value) setEndDate(e.target.value);
          }}
        />
      </Field>
      <Field label="To">
        <input
          type="date"
          name="endDate"
          className={inputStyles}
          min={startDate}
          value={endDate}
          required
          aria-describedby={hintId}
          aria-invalid={problem !== null}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={pending || problem !== null}>
        Send request
      </Button>
      {/* Closing the form while sending would hide a request that still goes
          through, and the lender would still be emailed. */}
      <Button variant="secondary" disabled={pending} onClick={onClose}>
        Cancel
      </Button>
      <div className="w-full">
        <p
          id={hintId}
          aria-live="polite"
          className={`text-sm ${problem ? "text-red-700" : "text-stone-600"}`}
        >
          {problem ?? (days === 1 ? "1 day" : `${days} days`)}
        </p>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}
