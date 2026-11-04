"use client";

import type { UsePaginatedQueryResult } from "convex/react";
import type { ReactNode } from "react";
import { Skeleton } from "./common";
import { ShowMore } from "./ShowMore";

/**
 * A page of requests in groups, each a paginated list with its own Show more,
 * for My requests and Incoming requests. A group shows once it has a request,
 * and the page shows `empty` when none has any.
 */
export function RequestGroups<Item>({
  groups,
  empty,
  row,
}: {
  groups: { title: string; list: UsePaginatedQueryResult<Item> }[];
  empty: ReactNode;
  row: (item: Item) => ReactNode;
}) {
  if (groups.some(({ list }) => list.status === "LoadingFirstPage")) {
    return <Skeleton heading itemHeight="h-[114px]" />;
  }
  if (groups.every(({ list }) => list.results.length === 0 && list.status === "Exhausted")) {
    return empty;
  }
  return groups.map(
    ({ title, list }) =>
      (list.results.length > 0 || list.status === "CanLoadMore") && (
        <section key={title} className="mb-10">
          <h2 className="mb-3 text-[13px] font-bold tracking-wider text-muted-foreground uppercase">
            {title}
          </h2>
          <ul className="grid gap-3">{list.results.map((item) => row(item))}</ul>
          <ShowMore status={list.status} loadMore={list.loadMore} />
        </section>
      ),
  );
}
