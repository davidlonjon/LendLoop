"use client";

import { useEffect } from "react";
import { errorMessage } from "@/components/format";
import { Button } from "@/components/ui/button";

// Shown in place of any page whose rendering or Convex query failed. On
// signed-in pages it replaces the header and navigation too: it wraps their
// layout, app/(signed-in)/layout.tsx. A failure in the root layout itself
// goes to global-error.tsx.
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 text-center">
      <p className="mb-4 text-muted-foreground">{errorMessage(error)}</p>
      <Button variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
