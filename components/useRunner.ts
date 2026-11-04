"use client";

import { useState } from "react";
import { errorMessage } from "./format";

/**
 * Runs a Convex mutation from a button or form, tracking whether it is in
 * flight and the message Convex refused it with, if any.
 */
export function useRunner() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error };
}
