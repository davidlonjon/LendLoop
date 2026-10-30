"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function CurrentUserSummary() {
  const { isAuthenticated } = useConvexAuth();
  // Skipped until Convex has the Clerk token, since the query refuses
  // signed-out callers.
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");

  if (!user) {
    return <p className="text-stone-500">Setting up your account…</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-lg">Welcome, {user.firstName ?? user.email}.</p>
      {user.role === "admin" && <Badge>Admin</Badge>}
      {user.trustedLender && <Badge>Trusted Lender</Badge>}
    </div>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-medium text-emerald-800">
      {children}
    </span>
  );
}
