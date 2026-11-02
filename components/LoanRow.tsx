import type { ReactNode } from "react";
import { formatRange, statusLabels } from "./format";
import { RelativeTime } from "./RelativeTime";
import { Badge } from "./common";

type Loan = {
  toolName: string;
  startDate: string;
  endDate: string;
  status: keyof typeof statusLabels;
  overdue: boolean;
  activity: { label: string; at: number }[];
};

/** One request or loan in a list: tool, other party, dates, status, actions. */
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
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{loan.toolName}</span>
          <Badge tone={status.tone}>{status.label}</Badge>
          {loan.overdue && <Badge tone="red">Overdue</Badge>}
        </div>
        <p className="mt-0.5 text-sm text-stone-600">
          {formatRange(loan)} · {party}
        </p>
        {note && <p className="mt-0.5 text-sm font-medium text-red-700">{note}</p>}
        {loan.activity.length > 0 && (
          <ul className="mt-1 text-xs text-stone-500" aria-label="Recent automation activity">
            {loan.activity.map((event) => (
              <li key={`${event.label}-${event.at}`}>
                {event.label} <RelativeTime at={event.at} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}
