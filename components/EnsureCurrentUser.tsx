"use client";

import { useConvexAuth, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";

// Creates the signed-in user's Convex record on their first visit, and keeps
// their email and first name current on later visits (decision 0003).
export function EnsureCurrentUser() {
  const { isAuthenticated } = useConvexAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    ensureCurrent()
      .then(() => setError(null))
      .catch((e: unknown) =>
        setError(
          e instanceof ConvexError ? String(e.data) : "Your account could not be set up.",
        ),
      );
  }, [isAuthenticated, ensureCurrent]);

  if (error === null) {
    return null;
  }
  return (
    <div role="alert" className="bg-red-50 px-4 py-3 text-center text-sm text-red-800">
      {error}
    </div>
  );
}
