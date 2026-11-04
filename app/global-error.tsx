"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import "./globals.css";

// Replaces the whole page when the root layout itself fails; that layout
// holds only the Clerk and Convex providers. It renders its own document,
// without them.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <title>Something went wrong · LendLoop</title>
        <p className="text-muted-foreground">
          LendLoop couldn&apos;t load this page. Please try again.
        </p>
        <Button variant="outline" onClick={() => retry()}>
          Try again
        </Button>
      </body>
    </html>
  );
}
