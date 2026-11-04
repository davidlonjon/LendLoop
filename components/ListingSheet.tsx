"use client";

import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToolForm, type ToolFields } from "./ToolForm";

/**
 * The listing form in a panel that slides in from the side, for a new tool
 * or an edit. The panel keeps the keyboard focus inside while it is open and
 * gives it back to the button that opened it.
 */
export function ListingSheet({
  open,
  onOpenChange,
  title,
  description,
  initial,
  initialPhotoUrl,
  submitLabel,
  savedMessage,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  initial?: ToolFields;
  initialPhotoUrl?: string | null;
  submitLabel: string;
  savedMessage: string;
  onSubmit: (fields: ToolFields) => Promise<unknown>;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="p-6 pb-2">
          <SheetTitle className="text-xl font-extrabold">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="p-6 pt-4">
          {open && (
            <ToolForm
              initial={initial}
              initialPhotoUrl={initialPhotoUrl}
              submitLabel={submitLabel}
              onSubmit={onSubmit}
              onCancel={() => onOpenChange(false)}
              onSaved={() => {
                onOpenChange(false);
                toast.success(savedMessage);
              }}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
