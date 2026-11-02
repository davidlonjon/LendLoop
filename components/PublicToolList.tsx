"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { Empty, Skeleton } from "./common";

/** Name and category only: the query returns nothing else (RULE-005). */
export function PublicToolList() {
  const {
    results: tools,
    status,
    loadMore,
  } = usePaginatedQuery(api.tools.listPublic, {}, { initialNumItems: PAGE_SIZE });
  if (status === "LoadingFirstPage") {
    return (
      <Skeleton
        count={6}
        layout="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
        itemHeight="h-[50px]"
        lines={1}
      />
    );
  }
  if (tools.length === 0 && status === "Exhausted") {
    return <Empty>No tools are available right now.</Empty>;
  }
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool, index) => (
          // The public list carries no IDs, so the position is the key.
          <li
            key={index}
            className="flex items-center justify-between rounded-lg border border-stone-200 bg-white px-4 py-3"
          >
            <span className="font-medium">{tool.name}</span>
            <span className="text-sm text-stone-500">{tool.category}</span>
          </li>
        ))}
      </ul>
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}
