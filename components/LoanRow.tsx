import { Mail, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import type { Category } from "@/convex/lib/model";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { formatRange } from "./format";
import { RelativeTime } from "./RelativeTime";
import { ToolPhoto } from "./ToolPhoto";

const statusLabels = {
  pending: { label: "Pending", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  declined: { label: "Declined", variant: "neutral" },
  cancelled: { label: "Cancelled", variant: "neutral" },
  returned: { label: "Returned", variant: "info" },
} as const;

type Loan = {
  toolId: Id<"tools">;
  toolName: string;
  toolCategory: Category;
  toolPhotoUrl: string | null;
  startDate: string;
  endDate: string;
  status: keyof typeof statusLabels;
  overdue: boolean;
  activity: { label: string; at: number }[];
};

/**
 * One request or loan in a list: the tool's picture and name, linking to its
 * page, the dates and the other party, the status, recent automation
 * activity, and the actions.
 */
export function LoanRow({
  loan,
  party,
  note,
  children,
}: {
  loan: Loan;
  party: string;
  /** What the person should do about this loan, under its dates. */
  note?: string;
  children?: ReactNode;
}) {
  const status = statusLabels[loan.status];
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4",
        loan.overdue && "border-destructive/40",
      )}
    >
      <ToolPhoto
        category={loan.toolCategory}
        src={loan.toolPhotoUrl}
        className="size-16 shrink-0 rounded-xl sm:size-20"
        iconClassName="size-7"
      />
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/tools/${loan.toolId}`} className="text-[17px] font-bold hover:underline">
            {loan.toolName}
          </Link>
          <Badge variant={status.variant}>{status.label}</Badge>
          {loan.overdue && <Badge variant="danger">Overdue</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {formatRange(loan)} · {party}
        </p>
        {note && (
          <p className="flex items-start gap-1.5 text-sm font-semibold text-danger-soft-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {note}
          </p>
        )}
        {loan.activity.length > 0 && (
          <ul
            className="flex flex-col gap-0.5 text-xs text-muted-foreground"
            aria-label="Recent automation activity"
          >
            {loan.activity.map((event) => (
              <li key={`${event.label}-${event.at}`} className="flex items-center gap-1.5">
                <Mail className="size-3.5 shrink-0" aria-hidden />
                <span>
                  {event.label} <RelativeTime at={event.at} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}
