import { CalendarDays, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { PaginatedQueryItem } from "convex/react";
import type { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { formatRange } from "./format";
import { Initial, TrustedLenderBadge } from "./Person";
import { ToolPhoto } from "./ToolPhoto";

export type Tool = PaginatedQueryItem<typeof api.tools.listAll>;

/** A tool on All tools. The whole card opens the tool's page. */
export function ToolCard({ tool }: { tool: Tool }) {
  const href = `/tools/${tool._id}`;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-md">
      <div className="relative">
        <ToolPhoto category={tool.category} src={tool.photoUrl} className="aspect-[4/3] w-full" />
        <AvailabilityBadge
          availableToday={tool.availableToday}
          overdue={tool.overdue}
          className="absolute top-3 left-3"
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="text-[17px] font-bold">
            {/* Stretched over the card, so a click anywhere opens the page, and
                its focus ring is drawn inside the card's edge, which clips. */}
            <Link
              href={href}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
            >
              {tool.name}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">
            {tool.category} · {tool.condition}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Initial name={tool.ownerFirstName} />
          {tool.isMine ? "Your listing" : `Lent by ${tool.ownerFirstName ?? "a neighbor"}`}
          {tool.ownerTrustedLender && <TrustedLenderBadge />}
        </div>
        {tool.overdue ? (
          <p className="flex items-start gap-1.5 text-sm text-danger-soft-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Not returned from its last loan yet, so it can&apos;t be requested for now.
          </p>
        ) : (
          tool.booked.length > 0 && (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
              Booked: {tool.booked.map(formatRange).join(", ")}
            </p>
          )
        )}
        {!tool.isMine && !tool.overdue && (
          // Above the stretched link, so it stays its own target.
          <Button asChild className="relative mt-auto w-full">
            <Link href={href}>Request to borrow</Link>
          </Button>
        )}
      </div>
    </article>
  );
}
