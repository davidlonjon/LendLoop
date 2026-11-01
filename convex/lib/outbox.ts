import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

// How outbox rows are delivered to n8n (decision 0005, RULE-018): one attempt
// at a time, each a scheduled action; a failed attempt is retried after a
// growing delay, and after the last one the row is marked failed.

/** The wait before attempts 2 to 5: 10 seconds, 1 minute, 5 minutes, 30 minutes. */
export const RETRY_DELAYS_MS = [10_000, 60_000, 5 * 60_000, 30 * 60_000];
/** The first attempt, then one retry per delay. */
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

/** How long a notification keeps its recipient's email and first name (RULE-021). */
export const KEEP_RECIPIENT_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Schedules an attempt to deliver the row, and keeps the scheduled job's ID so
 * that the sweep can tell an attempt still under way from one that stopped.
 */
export async function scheduleDelivery(ctx: MutationCtx, outboxId: Id<"outbox">, delayMs: number) {
  const deliveryJobId = await ctx.scheduler.runAfter(delayMs, internal.outbox.deliver, {
    outboxId,
  });
  await ctx.db.patch("outbox", outboxId, { deliveryJobId });
}

/**
 * Records how an attempt ended: delivered, or failed. A failed attempt is
 * retried after its delay, or marks the row failed if it was the last one.
 */
export async function recordOutcome(ctx: MutationCtx, row: Doc<"outbox">, error: string | null) {
  const attempts = row.attempts + 1;
  // The wait before the next attempt; none after the last one.
  const delay = RETRY_DELAYS_MS[attempts - 1];
  if (error === null) {
    await ctx.db.patch("outbox", row._id, {
      status: "delivered",
      attempts,
      nextAttemptAt: undefined,
      lastError: undefined,
    });
  } else if (delay === undefined) {
    await ctx.db.patch("outbox", row._id, {
      status: "failed",
      attempts,
      nextAttemptAt: undefined,
      lastError: error,
    });
  } else {
    await ctx.db.patch("outbox", row._id, {
      attempts,
      nextAttemptAt: Date.now() + delay,
      lastError: error,
    });
    await scheduleDelivery(ctx, row._id, delay);
  }
}
