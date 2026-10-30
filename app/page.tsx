import { Show, SignInButton } from "@clerk/nextjs";
import { CurrentUserSummary } from "@/components/CurrentUserSummary";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">LendLoop</h1>
      <p className="mt-3 text-lg text-stone-600">Borrow what you need. Lend what you don&apos;t.</p>
      <div className="mt-8">
        <Show when="signed-out">
          <SignInButton mode="modal">
            <button className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800">
              Sign in to lend or borrow
            </button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <CurrentUserSummary />
        </Show>
      </div>
    </main>
  );
}
