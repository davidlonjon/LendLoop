import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// A few small building blocks, styled with Tailwind, shared by every page.

/**
 * A ref that focuses its element when it appears, such as the first field of
 * a form that just opened. Defined once, so React calls it only on mount.
 */
export const focusOnMount = (element: HTMLElement | null) => element?.focus();

const buttonStyles = {
  primary: "bg-emerald-700 text-white hover:bg-emerald-800",
  secondary: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-100",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  // For an action that is rarely needed, such as an admin's Remove on someone's tool.
  quiet: "text-stone-600 hover:bg-red-50 hover:text-red-700",
} as const;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
    />
  );
}

/** A link that looks like a button, for a next step such as "List a tool". */
export function ButtonLink({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: keyof typeof buttonStyles;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`inline-block rounded-md px-3 py-1.5 text-sm font-medium ${buttonStyles[variant]}`}
    >
      {children}
    </Link>
  );
}

const badgeTones = {
  neutral: "bg-stone-100 text-stone-700",
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  blue: "bg-sky-100 text-sky-800",
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${badgeTones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-stone-200 bg-white p-4 ${className}`}>{children}</div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">{title}</h2>
      {children}
    </section>
  );
}

/** Nothing to show, and the next step when there is one. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">
      <p>{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/**
 * Grey placeholders shaped and sized like the items being loaded, so the page
 * keeps its layout when they arrive. Screen readers hear "Loading…".
 */
export function Skeleton({
  count = 3,
  layout = "grid gap-2",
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
      {heading && <div aria-hidden className="mb-3 h-5 w-32 animate-pulse rounded bg-stone-200" />}
      <div aria-hidden className={layout}>
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className={`${itemHeight} animate-pulse overflow-hidden rounded-lg border border-stone-200 bg-white px-4 py-4`}
          >
            <div className="h-4 w-1/3 rounded bg-stone-200" />
            {lines === 2 && <div className="mt-2 h-3 w-1/2 rounded bg-stone-100" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) {
    return null;
  }
  return (
    <p role="alert" className="text-sm text-red-700">
      {children}
    </p>
  );
}

export const inputStyles =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      {children}
    </label>
  );
}
