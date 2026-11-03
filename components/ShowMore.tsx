"use client";

import type { PaginationStatus } from "convex/react";
import { Button } from "@/components/ui/button";

// How many items a list asks Convex for at a time.
const PAGE_SIZE = 20;

/** usePaginatedQuery's options: a first page of PAGE_SIZE items. */
export const firstPage = { initialNumItems: PAGE_SIZE };

/** Loads the next page of a paginated list, while there is one. */
export function ShowMore({
  status,
  loadMore,
}: {
  status: PaginationStatus;
  loadMore: (numItems: number) => void;
}) {
  if (status !== "CanLoadMore" && status !== "LoadingMore") {
    return null;
  }
  // The button stays in place while the next page loads.
  return (
    <div className="mt-3 flex justify-center">
      <Button
        variant="outline"
        disabled={status === "LoadingMore"}
        onClick={() => loadMore(PAGE_SIZE)}
      >
        {status === "LoadingMore" ? "Loading…" : "Show more"}
      </Button>
    </div>
  );
}
