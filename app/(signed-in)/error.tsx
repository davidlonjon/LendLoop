"use client";

import { errorMessage } from "@/components/format";
import { Button } from "@/components/ui";

// Shown when a query fails, for example an admin page opened by a user.
export default function SignedInError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="py-12 text-center">
      <p className="mb-4 text-stone-700">{errorMessage(error)}</p>
      <Button variant="secondary" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
