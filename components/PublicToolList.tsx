"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Empty, Skeleton } from "./common";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { ToolPhoto } from "./ToolPhoto";

/** Name, category and photo only: the query returns nothing else (RULE-005). */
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
        layout="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        itemHeight="h-[274px]"
      />
    );
  }
  if (tools.length === 0 && status === "Exhausted") {
    return <Empty>No tools are available right now.</Empty>;
  }
  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool, index) => (
          // The public list carries no IDs, so the position is the key.
          <li key={index} className="overflow-hidden rounded-2xl border bg-card">
            <ToolPhoto
              category={tool.category}
              src={tool.photoUrl}
              className="aspect-[16/10] w-full"
            />
            <div className="flex flex-col gap-0.5 p-4">
              <span className="text-[17px] font-bold">{tool.name}</span>
              <span className="text-sm text-muted-foreground">{tool.category}</span>
            </div>
          </li>
        ))}
      </ul>
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}
