"use client";

import { useEffect } from "react";
import { Button } from "@/components/common";
import "./globals.css";

// Replaces the whole page when the root layout fails, for example when the
// navigation's query throws. It renders its own document, without the header
// or the Clerk and Convex providers.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col items-center justify-center gap-4 px-4 text-center">
        <title>Something went wrong · LendLoop</title>
        <p className="text-stone-700">LendLoop couldn&apos;t load this page. Please try again.</p>
        <Button variant="secondary" onClick={() => retry()}>
          Try again
        </Button>
      </body>
    </html>
  );
}
