"use client";

import type { PaginationStatus } from "convex/react";
import { Button, Loading } from "./ui";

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
  if (status === "LoadingMore") {
    return <Loading />;
  }
  if (status !== "CanLoadMore") {
    return null;
  }
  return (
    <div className="mt-3 flex justify-center">
      <Button variant="secondary" onClick={() => loadMore(PAGE_SIZE)}>
        Show more
      </Button>
    </div>
  );
}
