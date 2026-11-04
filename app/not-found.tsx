import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
        <p className="text-sm font-bold tracking-wide text-primary uppercase">404</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Page not found</h1>
        <p className="text-muted-foreground">There is no page at this address.</p>
        <Button asChild size="lg">
          <Link href="/">Back to LendLoop</Link>
        </Button>
      </main>
    </>
  );
}
