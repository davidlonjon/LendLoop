"use client";

import { useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "./format";

// Creates the signed-in user's Convex record on their first visit, and keeps
// their email and first name current on later visits (decision 0003). As in
// Convex's useStoreUserEffect, it runs again for another account, and its
// cleanup clears the error once the user signs out or switches account.
export function EnsureCurrentUser() {
  const { isAuthenticated } = useConvexAuth();
  const { userId } = useAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    // Ignores the answer for an account that is no longer signed in.
    let current = true;
    ensureCurrent().catch((e: unknown) => {
      if (current) {
        setError(e instanceof ConvexError ? errorMessage(e) : "Your account could not be set up.");
      }
    });
    return () => {
      current = false;
      setError(null);
    };
  }, [isAuthenticated, userId, ensureCurrent]);

  if (error === null) {
    return null;
  }
  return (
    <div
      role="alert"
      className="bg-danger-soft px-4 py-3 text-center text-sm text-danger-soft-foreground"
    >
      {error}
    </div>
  );
}
