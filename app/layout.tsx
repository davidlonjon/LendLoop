import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppNav } from "@/components/AppNav";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        {/* `dynamic` puts the nonce from proxy.ts on Clerk's scripts, so the
            Content-Security-Policy lets them load. */}
        <ClerkProvider dynamic>
          <ConvexClientProvider>
            <header className="border-b border-stone-200 bg-white">
              <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                <Link href="/" className="text-lg font-semibold tracking-tight">
                  Lend<span className="text-emerald-700">Loop</span>
                </Link>
                <Show when="signed-in">
                  <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">
                    <AppNav />
                  </div>
                </Show>
                <div className="ml-auto flex items-center">
                  <Show when="signed-out">
                    <SignInButton mode="modal">
                      <button className="rounded-md px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100">
                        Sign in
                      </button>
                    </SignInButton>
                  </Show>
                  <Show when="signed-in">
                    <UserButton />
                  </Show>
                </div>
              </div>
            </header>
            {children}
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
