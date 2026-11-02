"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { createContext, useContext, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Button } from "./common";

export type Me = NonNullable<FunctionReturnType<typeof api.users.current>>;

const MeContext = createContext<Me | null>(null);

/** The signed-in user's own profile. Only inside SignedInGate. */
export function useMe(): Me {
  const me = useContext(MeContext);
  if (me === null) {
    throw new Error("useMe must be used inside SignedInGate.");
  }
  return me;
}

/**
 * Renders its children once Convex has the Clerk token and the user's record
 * exists, so pages can call queries that require a signed-in user. It only
 * shapes the page: Convex checks every call on its own (RULE-001).
 */
export function SignedInGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.current, isAuthenticated ? {} : "skip");

  if (isLoading) {
    // Where the page's title will be. The page then draws its own skeleton
    // below it, shaped like its items, so nothing on screen moves.
    return (
      <div role="status" data-gate-skeleton>
        <span className="sr-only">Loading…</span>
        <div aria-hidden className="mb-6 h-8 w-48 animate-pulse rounded bg-stone-200" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return (
      <div className="py-12 text-center">
        <p className="mb-4 text-stone-600">Sign in to lend or borrow.</p>
        <SignInButton mode="modal">
          <Button>Sign in</Button>
        </SignInButton>
      </div>
    );
  }
  if (!me) {
    return <p className="text-sm text-stone-500">Setting up your account…</p>;
  }
  return <MeContext value={me}>{children}</MeContext>;
}
