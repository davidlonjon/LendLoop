import { Badge } from "./common";

/**
 * A tool's state today. Overdue wins over "Lent out": the tool can't be
 * requested until its lender marks it returned (RULE-009).
 */
export function AvailabilityBadge({
  availableToday,
  overdue,
}: {
  availableToday: boolean;
  overdue: boolean;
}) {
  if (overdue) {
    return <Badge tone="red">Overdue</Badge>;
  }
  return availableToday ? (
    <Badge tone="green">Available today</Badge>
  ) : (
    <Badge tone="amber">Lent out</Badge>
  );
}
