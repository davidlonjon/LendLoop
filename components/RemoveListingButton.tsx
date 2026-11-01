"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, ErrorText } from "./ui";
import { useRunner } from "./useRunner";

/** Removes a listing after a confirmation that spells out the effects (RULE-007). */
export function RemoveListingButton({
  toolId,
  label = "Remove",
}: {
  toolId: Id<"tools">;
  label?: string;
}) {
  const remove = useMutation(api.tools.remove);
  const { run, pending, error } = useRunner();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button variant="danger" onClick={() => setConfirming(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div className="w-full rounded-md bg-red-50 p-3 text-sm">
      <p className="mb-2 text-red-900">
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
        <Button variant="secondary" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
