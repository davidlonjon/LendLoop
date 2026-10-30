import type { ReactNode } from "react";
import { formatRange, statusLabels } from "./format";
import { Badge } from "./ui";

type Loan = {
  toolName: string;
  startDate: string;
  endDate: string;
  status: keyof typeof statusLabels;
  overdue: boolean;
};

/** One request or loan in a list: tool, other party, dates, status, actions. */
export function LoanRow({
  loan,
  party,
  children,
}: {
  loan: Loan;
  party: string;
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
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}
