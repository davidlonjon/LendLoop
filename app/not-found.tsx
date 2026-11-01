import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 text-center">
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mb-4 text-stone-600">There is no page at this address.</p>
      <Link href="/" className="text-emerald-700 underline">
        Back to LendLoop
      </Link>
    </main>
  );
}
