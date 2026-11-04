"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { Inbox, LayoutGrid, Package, Plus, Send, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { ThemeMenu } from "./ThemeMenu";

type Counts = { incomingPending: number; myOverdue: number };

type NavItem = {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  /** What to flag beside the link, from the counts. */
  mark?: (counts: Counts) => ReactNode;
};

const items: NavItem[] = [
  { href: "/tools", label: "All tools", short: "Tools", icon: LayoutGrid },
  { href: "/listings", label: "My listings", short: "Listings", icon: Package },
  {
    href: "/requests",
    label: "My requests",
    short: "Requests",
    icon: Send,
    mark: ({ myOverdue }) => myOverdue > 0 && <OverdueMark count={myOverdue} />,
  },
  {
    href: "/incoming",
    label: "Incoming requests",
    short: "Incoming",
    icon: Inbox,
    mark: ({ incomingPending }) => incomingPending > 0 && <WaitingMark count={incomingPending} />,
  },
];
const adminItem: NavItem = { href: "/admin", label: "Admin", short: "Admin", icon: ShieldCheck };

/**
 * The signed-in app's frame: a sidebar on wide screens, a top bar, and a tab
 * bar at the bottom of phones. Who is signed in, the admin link and the
 * counts all come from Convex, like the pages themselves, so the frame and
 * the page never disagree.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  // Numbers only, once the user exists in Convex.
  const counts = useQuery(api.loans.counts, me ? {} : "skip");
  // The link is hidden from users; Convex refuses their calls anyway.
  const nav = me?.role === "admin" ? [...items, adminItem] : items;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside
        aria-label="Sidebar"
        className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-sidebar px-4 py-5 lg:flex"
      >
        <Logo href={isAuthenticated ? "/tools" : "/"} className="px-2" />
        {isAuthenticated && (
          <nav aria-label="Main" className="flex flex-col gap-1">
            {nav.map((item) => (
              <SidebarLink
                key={item.href}
                item={item}
                active={isActive(item.href)}
                counts={counts}
              />
            ))}
          </nav>
        )}
        <div className="mt-auto flex items-center gap-2 px-1">
          {isAuthenticated ? (
            <>
              <UserButton />
              {/* The name and email from Convex, beside Clerk's account
                  button, whose spoken name doesn't include them. */}
              {me && (
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{me.firstName ?? "You"}</span>
                  <span className="truncate text-xs text-muted-foreground">{me.email}</span>
                </span>
              )}
            </>
          ) : (
            <SignInButton mode="modal">
              <Button variant="outline" className="w-full">
                Sign in
              </Button>
            </SignInButton>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur lg:px-8">
          <Logo href={isAuthenticated ? "/tools" : "/"} className="lg:hidden" />
          <div className="ml-auto flex items-center gap-2">
            <ThemeMenu />
            {isAuthenticated && (
              <Button asChild className="hidden sm:inline-flex">
                <Link href="/listings?new=1">
                  <Plus aria-hidden />
                  List a tool
                </Link>
              </Button>
            )}
            {isAuthenticated && (
              <span className="flex lg:hidden">
                <UserButton />
              </span>
            )}
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 lg:px-8 lg:pt-8 lg:pb-12">
          {children}
        </main>
      </div>

      {isAuthenticated && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 grid border-t bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
          style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        >
          {nav.map((item) => (
            <TabLink key={item.href} item={item} active={isActive(item.href)} counts={counts} />
          ))}
        </nav>
      )}
    </div>
  );
}

function SidebarLink({
  item,
  active,
  counts,
}: {
  item: NavItem;
  active: boolean;
  counts: Counts | undefined;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
        active &&
          "bg-brand-soft text-brand-soft-foreground hover:bg-brand-soft hover:text-brand-soft-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden />
      <span className="flex-1">{item.label}</span>
      {counts && item.mark?.(counts)}
    </Link>
  );
}

function TabLink({
  item,
  active,
  counts,
}: {
  item: NavItem;
  active: boolean;
  counts: Counts | undefined;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold text-muted-foreground",
        active && "text-brand-soft-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden />
      <span>{item.short}</span>
      {counts && item.mark && (
        <span className="absolute top-1.5 left-1/2 ml-2">{item.mark(counts)}</span>
      )}
    </Link>
  );
}

/** How many requests wait for the lender's answer; "99+" above 99. */
function WaitingMark({ count }: { count: number }) {
  return (
    <>
      <span
        aria-hidden
        className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs leading-5 font-bold text-primary-foreground"
      >
        {count > 99 ? "99+" : count}
      </span>
      <span className="sr-only">, {count > 99 ? "over 99" : count} waiting for your answer</span>
    </>
  );
}

/** A red dot while one of the borrower's loans is overdue (RULE-013). */
function OverdueMark({ count }: { count: number }) {
  return (
    <>
      <span aria-hidden className="block size-2.5 rounded-full bg-destructive" />
      <span className="sr-only">, {count === 1 ? "1 overdue loan" : `${count} overdue loans`}</span>
    </>
  );
}
