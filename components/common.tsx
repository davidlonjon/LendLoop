import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Badge as UiBadge } from "@/components/ui/badge";
import { Button as UiButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The page-level building blocks every page shares, on the design tokens in
// app/globals.css. Smaller parts come from shadcn/ui in components/ui/.

/**
 * A ref that focuses its element when it appears, such as the first field of
 * a form that just opened. Defined once, so React calls it only on mount.
 */
export const focusOnMount = (element: HTMLElement | null) => element?.focus();

const buttonVariants = {
  primary: "default",
  secondary: "outline",
  danger: "destructive-outline",
  quiet: "quiet",
} as const;

/** The app's buttons, by purpose. */
export function Button({
  variant = "primary",
  ...props
}: Omit<ComponentProps<typeof UiButton>, "variant"> & {
  variant?: keyof typeof buttonVariants;
}) {
  return <UiButton type="button" variant={buttonVariants[variant]} {...props} />;
}

/** A link that looks like a button, for a next step such as "List a tool". */
export function ButtonLink({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: keyof typeof buttonVariants;
  children: ReactNode;
}) {
  return (
    <UiButton asChild variant={buttonVariants[variant]}>
      <Link href={href}>{children}</Link>
    </UiButton>
  );
}

const badgeTones = {
  neutral: "neutral",
  green: "success",
  amber: "warning",
  red: "danger",
  blue: "info",
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return <UiBadge variant={badgeTones[tone]}>{children}</UiBadge>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-5 text-card-foreground", className)}>
      {children}
    </div>
  );
}

/** A page's title, a line under it, and its main actions. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{title}</h1>
        {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-[13px] font-bold tracking-wider text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Nothing to show, and the next step when there is one. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-10 text-center text-[15px] text-muted-foreground">
      <p className="max-w-md">{children}</p>
      {action}
    </div>
  );
}

/**
 * Grey placeholders shaped and sized like the items being loaded, so the page
 * keeps its layout when they arrive. Screen readers hear "Loading…".
 */
export function Skeleton({
  count = 3,
  layout = "grid gap-3",
  itemHeight,
  lines = 2,
  heading = false,
}: {
  count?: number;
  /** The list's own grid classes. */
  layout?: string;
  /** A Tailwind height close to the real item's. */
  itemHeight: string;
  lines?: 1 | 2;
  /** A bar in place of a section's title. */
  heading?: boolean;
}) {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      {heading && <div aria-hidden className="mb-3 h-5 w-32 animate-pulse rounded bg-muted" />}
      <div aria-hidden className={layout}>
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className={cn(
              itemHeight,
              "animate-pulse overflow-hidden rounded-2xl border bg-card p-4",
            )}
          >
            <div className="h-4 w-1/3 rounded bg-muted" />
            {lines === 2 && <div className="mt-2 h-3 w-1/2 rounded bg-muted/70" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export const inputStyles =
  "h-11 w-full rounded-xl border border-input bg-card px-3.5 text-[15px] text-foreground outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-invalid:border-destructive";

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) {
    return null;
  }
  return (
    <p role="alert" className="text-sm font-medium text-destructive">
      {children}
    </p>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}
