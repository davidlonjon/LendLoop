"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorText } from "./common";
import { useRunner } from "./useRunner";

/**
 * Removes a listing after a confirmation that spells out the effects
 * (RULE-007). The dialog opens on "Keep it", the safe choice, and gives the
 * focus back to the button when it closes.
 */
export function RemoveListingButton({
  toolId,
  label = "Remove",
  quiet = false,
}: {
  toolId: Id<"tools">;
  label?: string;
  /** A button that doesn't draw the eye, for an admin's Remove. */
  quiet?: boolean;
}) {
  const remove = useMutation(api.tools.remove);
  const { run, pending, error } = useRunner();
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant={quiet ? "quiet" : "destructive-outline"}>{label}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove this listing?</AlertDialogTitle>
          <AlertDialogDescription>
            Its pending requests and loans that haven&apos;t started are cancelled, and their
            borrowers are told. A loan in progress continues.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ErrorText>{error}</ErrorText>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Keep it</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(event) => {
              // Stay open until Convex answers, to show a refusal.
              event.preventDefault();
              void run(() => remove({ toolId })).then((ok) => {
                if (ok) {
                  setOpen(false);
                  toast.success("Listing removed");
                }
              });
            }}
          >
            Remove listing
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
