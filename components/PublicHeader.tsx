"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "./Logo";
import { ThemeMenu } from "./ThemeMenu";

/**
 * The header of the public pages. A client component, so Clerk's <Show>
 * follows the browser's sign-in state and updates without a reload.
 */
export function PublicHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-8 px-4 py-3 lg:px-6">
        <Logo />
        <nav
          aria-label="Sections"
          className="hidden items-center gap-6 text-[15px] font-medium text-muted-foreground md:flex"
        >
          <Link href="/#how" className="hover:text-foreground">
            How it works
          </Link>
          <Link href="/#available" className="hover:text-foreground">
            Available today
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeMenu />
          <Show when="signed-out">
            <SignInButton mode="modal">
              <Button>Sign in</Button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <Button asChild>
              <Link href="/tools">Open LendLoop</Link>
            </Button>
          </Show>
        </div>
      </div>
    </header>
  );
}
