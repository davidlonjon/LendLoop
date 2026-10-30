"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { createContext, useContext, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Button, Loading } from "./ui";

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
    return <Loading />;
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
