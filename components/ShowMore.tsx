"use client";

import type { PaginationStatus } from "convex/react";
import { Button } from "./common";

// How many items a list asks Convex for at a time.
export const PAGE_SIZE = 20;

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
        variant="secondary"
        disabled={status === "LoadingMore"}
        onClick={() => loadMore(PAGE_SIZE)}
      >
        {status === "LoadingMore" ? "Loading…" : "Show more"}
      </Button>
    </div>
  );
}
