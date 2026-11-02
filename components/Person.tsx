import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** A first name's initial in a circle: the app shows no one's photo or email. */
export function Initial({ name, className }: { name: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground",
        className,
      )}
    >
      {(name ?? "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-xs font-semibold text-info-soft-foreground">
      <BadgeCheck className="size-3.5" aria-hidden />
      Trusted Lender
    </span>
  );
}
