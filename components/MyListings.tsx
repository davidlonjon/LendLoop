"use client";

import { useMutation, usePaginatedQuery, type PaginatedQueryItem } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { formatRange } from "./format";
import { RemoveListingButton } from "./RemoveListingButton";
import { PAGE_SIZE, ShowMore } from "./ShowMore";
import { ToolForm } from "./ToolForm";
import { useDisclosure } from "./useDisclosure";
import { Button, Card, Empty, PageHeader, Skeleton } from "./common";

type Listing = PaginatedQueryItem<typeof api.tools.listMine>;

export function MyListings() {
  const {
    results: listings,
    status,
    loadMore,
  } = usePaginatedQuery(api.tools.listMine, {}, { initialNumItems: PAGE_SIZE });
  const create = useMutation(api.tools.create);
  const { open: adding, triggerRef, show, hide } = useDisclosure();

  return (
    <>
      <PageHeader title="My listings">
        {!adding && (
          <Button ref={triggerRef} onClick={show}>
            List a tool
          </Button>
        )}
      </PageHeader>
      {adding && (
        <Card className="mb-6">
          <h2 className="mb-3 font-semibold">List a tool</h2>
          <ToolForm submitLabel="List it" onSubmit={create} onCancel={hide} />
        </Card>
      )}
      {status === "LoadingFirstPage" ? (
        <Skeleton count={2} layout="grid gap-3" itemHeight="h-[140px]" />
      ) : listings.length === 0 && status === "Exhausted" ? (
        <Empty action={!adding && <Button onClick={show}>List your first tool</Button>}>
          You haven&apos;t listed any tools yet. Neighbors can ask to borrow what you list.
        </Empty>
      ) : (
        <ul className="grid gap-3">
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
  const { open: editing, triggerRef, show, hide } = useDisclosure();

  if (editing) {
    return (
      <Card>
        <ToolForm
          initial={{
            name: listing.name,
            category: listing.category,
            condition: listing.condition,
            description: listing.description,
          }}
          submitLabel="Save changes"
          onSubmit={(fields) => update({ toolId: listing._id, ...fields })}
          onCancel={hide}
        />
      </Card>
    );
  }
  return (
    <Card className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{listing.name}</h2>
          <AvailabilityBadge availableToday={listing.availableToday} overdue={listing.overdue} />
        </div>
        <p className="mt-0.5 text-sm text-stone-500">
          {listing.category} · {listing.condition}
        </p>
        <p className="mt-2 text-sm text-stone-700">{listing.description}</p>
        {listing.booked.length > 0 && (
          <p className="mt-2 text-sm text-stone-600">
            Booked: {listing.booked.map(formatRange).join(", ")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button ref={triggerRef} variant="secondary" onClick={show}>
          Edit
        </Button>
        <RemoveListingButton toolId={listing._id} />
      </div>
    </Card>
  );
}
