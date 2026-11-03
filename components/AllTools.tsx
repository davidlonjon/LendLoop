"use client";

import { usePaginatedQuery } from "convex/react";
import { Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, type Category } from "@/convex/lib/model";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ButtonLink, Empty, PageHeader, Skeleton, inputStyles } from "./common";
import { firstPage, ShowMore } from "./ShowMore";
import { ToolCard } from "./ToolCard";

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
  const [category, setCategory] = useState<Category | "">("");
  const [searchText, setSearchText] = useState("");
  const [availableToday, setAvailableToday] = useState(false);
  const switchId = useId();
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
    firstPage,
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
      <PageHeader title="All tools" description="Tools your neighbors are happy to lend." />

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="relative min-w-0 flex-1 basis-72">
            <span className="sr-only">Search</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              name="search"
              placeholder="Search tools by name"
              autoComplete="off"
              className={cn(inputStyles, "rounded-full pl-10")}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </label>
          <div className="flex items-center gap-3">
            <Switch id={switchId} checked={availableToday} onCheckedChange={setAvailableToday} />
            <Label htmlFor={switchId} className="text-sm font-semibold">
              Available today
            </Label>
          </div>
        </div>
        <div
          role="group"
          aria-label="Category"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          {["", ...CATEGORIES].map((value) => {
            const pressed = category === value;
            return (
              <button
                key={value || "all"}
                type="button"
                aria-pressed={pressed}
                onClick={() => setCategory(value as Category | "")}
                className={cn(
                  "h-9 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors",
                  pressed
                    ? "border-foreground bg-foreground text-background"
                    : "border-input bg-card text-foreground hover:bg-accent",
                )}
              >
                {value || "All"}
              </button>
            );
          })}
        </div>
      </div>

      {status === "LoadingFirstPage" ? (
        <Skeleton
          count={6}
          layout="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
          itemHeight="h-[380px]"
        />
      ) : tools.length === 0 && status === "Exhausted" ? (
        <Empty
          action={
            filtered ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <ButtonLink href="/listings?new=1">List a tool</ButtonLink>
            )
          }
        >
          {empty}
        </Empty>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {tools.map((tool) => (
            <li key={tool._id}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}
