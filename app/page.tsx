import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicToolList } from "@/components/PublicToolList";

export default function Home() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
        <h1 className="text-4xl font-semibold tracking-tight">LendLoop</h1>
        <p className="mt-3 text-lg text-stone-600">
          Borrow what you need. Lend what you don&apos;t.
        </p>
        <div className="mt-6">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800">
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <Link
              href="/tools"
              className="inline-block rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
            >
              Browse all tools
            </Link>
          </Show>
        </div>
        <section className="mt-12">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">
            Available today
          </h2>
          <PublicToolList />
        </section>
      </main>
    </>
  );
}
