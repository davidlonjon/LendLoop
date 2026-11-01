"use client";

import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { api } from "@/convex/_generated/api";

const links = [
  { href: "/tools", label: "All tools" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming requests" },
];

export function AppNav() {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  // Numbers only, once the user exists in Convex.
  const counts = useQuery(api.loans.counts, me ? {} : "skip");
  // The link is hidden from users; Convex refuses their calls anyway.
  const all = me?.role === "admin" ? [...links, { href: "/admin", label: "Admin" }] : links;
  const marks: Record<string, ReactNode> = {
    "/requests": counts && counts.myOverdue > 0 && <OverdueFlag count={counts.myOverdue} />,
    "/incoming": counts && counts.incomingPending > 0 && (
      <WaitingCount count={counts.incomingPending} />
    ),
  };

  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1">
      {all.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${
              active
                ? "bg-stone-100 font-medium text-stone-900"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            {label}
            {marks[href]}
          </Link>
        );
      })}
    </nav>
  );
}

/** How many requests wait for the lender's answer. */
function WaitingCount({ count }: { count: number }) {
  return (
    <>
      <span
        aria-hidden
        className="rounded-full bg-emerald-700 px-1.5 text-xs leading-5 font-medium text-white"
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">, {count > 99 ? "over 99" : count} waiting for your answer</span>
    </>
  );
}

/** A red dot while one of the borrower's loans is overdue (RULE-013). */
function OverdueFlag({ count }: { count: number }) {
  return (
    <>
      <span aria-hidden className="size-2 rounded-full bg-red-600" />
      <span className="sr-only">, {count === 1 ? "1 overdue loan" : `${count} overdue loans`}</span>
    </>
  );
}
