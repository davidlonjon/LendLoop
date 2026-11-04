"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { CalendarDays, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader, Skeleton } from "./common";
import { formatRange } from "./format";
import { ListingSheet } from "./ListingSheet";
import { RemoveListingButton } from "./RemoveListingButton";
import { firstPage, ShowMore } from "./ShowMore";
import { ToolPhoto } from "./ToolPhoto";

type Listing = PaginatedQueryItem<typeof api.tools.listMine>;

export function MyListings() {
  const {
    results: listings,
    status,
    loadMore,
  } = usePaginatedQuery(api.tools.listMine, {}, firstPage);
  const create = useMutation(api.tools.create);
  // "List a tool" elsewhere in the app links here with ?new=1, which opens
  // the form; closing it takes the parameter off the address.
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("new") === "1";
  const [opened, setOpened] = useState(false);
  const adding = opened || requested;
  const setAdding = (open: boolean) => {
    setOpened(open);
    if (!open && requested) router.replace("/listings", { scroll: false });
  };

  return (
    <>
      <PageHeader title="My listings" description="What you lend, and when it is booked.">
        <Button onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          List a tool
        </Button>
      </PageHeader>
      <ListingSheet
        open={adding}
        onOpenChange={setAdding}
        title="List a tool"
        description="Neighbors see its name, category, condition and description, and your first name."
        submitLabel="List it"
        savedMessage="Listed. Your neighbors can see it now."
        onSubmit={({ photoId, ...fields }) => create({ ...fields, photoId: photoId ?? undefined })}
      />
      {status === "LoadingFirstPage" ? (
        <Skeleton count={2} layout="grid gap-4" itemHeight="h-[148px]" />
      ) : listings.length === 0 && status === "Exhausted" ? (
        <Empty action={<Button onClick={() => setAdding(true)}>List your first tool</Button>}>
          You haven&apos;t listed any tools yet. Neighbors can ask to borrow what you list.
        </Empty>
      ) : (
        <ul className="grid gap-4">
          {listings.map((listing) => (
            <li key={listing._id}>
              <ListingCard listing={listing} />
            </li>
          ))}
        </ul>
      )}
      <ShowMore status={status} loadMore={loadMore} />
    </>
  );
}

function ListingCard({ listing }: { listing: Listing }) {
  const update = useMutation(api.tools.update);
  const [editing, setEditing] = useState(false);

  return (
    <article className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center">
      <ToolPhoto
        category={listing.category}
        src={listing.photoUrl}
        className="aspect-[4/3] w-full shrink-0 rounded-xl sm:size-28 sm:aspect-square"
        iconClassName="size-9"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-bold">{listing.name}</h2>
          <AvailabilityBadge
            availableToday={listing.availableToday}
            overdue={listing.overdue}
            className="bg-secondary shadow-none"
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {listing.category} · {listing.condition}
        </p>
        <p className="line-clamp-2 text-sm">{listing.description}</p>
        {listing.booked.length > 0 && (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
            Booked: {listing.booked.map(formatRange).join(", ")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link href={`/tools/${listing._id}`}>View</Link>
        </Button>
        <Button variant="outline" onClick={() => setEditing(true)}>
          <Pencil aria-hidden />
          Edit
        </Button>
        <RemoveListingButton toolId={listing._id} />
      </div>
      <ListingSheet
        open={editing}
        onOpenChange={setEditing}
        title={`Edit ${listing.name}`}
        description="Changes show to your neighbors right away."
        initial={{
          name: listing.name,
          category: listing.category,
          condition: listing.condition,
          description: listing.description,
        }}
        initialPhotoUrl={listing.photoUrl}
        submitLabel="Save changes"
        savedMessage="Changes saved"
        onSubmit={(fields) => update({ toolId: listing._id, ...fields })}
      />
    </article>
  );
}
