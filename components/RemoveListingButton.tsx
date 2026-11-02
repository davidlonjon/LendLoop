"use client";

import { useMutation } from "convex/react";
import { useId } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, ErrorText, focusOnMount } from "./common";
import { useDisclosure } from "./useDisclosure";
import { useRunner } from "./useRunner";

/** Removes a listing after a confirmation that spells out the effects (RULE-007). */
export function RemoveListingButton({
  toolId,
  label = "Remove",
  quiet = false,
}: {
  toolId: Id<"tools">;
  label?: string;
  /** A button that doesn't draw the eye, for an admin's Remove on every tool. */
  quiet?: boolean;
}) {
  const remove = useMutation(api.tools.remove);
  const { run, pending, error } = useRunner();
  const { open: confirming, triggerRef, show, hide } = useDisclosure();
  const questionId = useId();

  if (!confirming) {
    return (
      <Button ref={triggerRef} variant={quiet ? "quiet" : "danger"} onClick={show}>
        {label}
      </Button>
    );
  }
  // Focus goes to "Keep it", the safe choice; the group's name reads the
  // question out to screen readers.
  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className="w-full rounded-md bg-red-50 p-3 text-sm"
    >
      <p id={questionId} className="mb-2 text-red-900">
        Remove this listing? Its pending requests and loans that haven&apos;t started are cancelled,
        and their borrowers are told. A loan in progress continues.
      </p>
      <div className="flex gap-2">
        <Button
          variant="danger"
          disabled={pending}
          onClick={() => void run(() => remove({ toolId }))}
        >
          Remove listing
        </Button>
        <Button ref={focusOnMount} variant="secondary" disabled={pending} onClick={hide}>
          Keep it
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
