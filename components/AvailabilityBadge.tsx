import { cn } from "@/lib/utils";

const states = {
  available: { label: "Available today", text: "text-brand-soft-foreground", dot: "bg-primary" },
  lent: { label: "Lent out", text: "text-warning-soft-foreground", dot: "bg-[#e2a33b]" },
  overdue: { label: "Overdue", text: "text-danger-soft-foreground", dot: "bg-destructive" },
} as const;

/**
 * A tool's state today, as a chip with a coloured dot. Overdue wins over
 * "Lent out": the tool can't be requested until its lender marks it returned
 * (RULE-009).
 */
export function AvailabilityBadge({
  availableToday,
  overdue,
  className,
}: {
  availableToday: boolean;
  overdue: boolean;
  className?: string;
}) {
  const state = states[overdue ? "overdue" : availableToday ? "available" : "lent"];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-bold shadow-sm",
        state.text,
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", state.dot)} />
      {state.label}
    </span>
  );
}
