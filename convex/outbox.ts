import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { signatureHeaders } from "./lib/signing";

// Delivery of outbox rows to n8n's request notification webhook (decision
// 0005, RULE-018). Each attempt is an action, since mutations can't make
// HTTP calls. A failed attempt is retried after a growing delay; after the
// last one the row is marked failed, which admins see.

/** The wait before attempts 2 to 5: 10 seconds, 1 minute, 5 minutes, 30 minutes. */
export const RETRY_DELAYS_MS = [10_000, 60_000, 5 * 60_000, 30 * 60_000];
/** The first attempt, then one retry per delay. */
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
// n8n answers as soon as it has checked the signature, before sending the email.
const REQUEST_TIMEOUT_MS = 10_000;

export const get = internalQuery({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => await ctx.db.get("outbox", outboxId),
});

export const deliver = internalAction({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const row = await ctx.runQuery(internal.outbox.get, { outboxId });
    if (row === null || row.status !== "pending") {
      return;
    }
    let error: string | null = null;
    try {
      const url = process.env.N8N_WEBHOOK_URL;
      const secret = process.env.CONVEX_TO_N8N_SECRET;
      if (!url || !secret) {
        throw new Error("N8N_WEBHOOK_URL or CONVEX_TO_N8N_SECRET is not set in Convex.");
      }
      // The event ID and type, and the fields RULE-015 allows. Nothing else.
      const body = JSON.stringify({ eventId: row._id, type: row.type, ...row.payload });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(await signatureHeaders(secret, body)),
          },
          body,
          signal: controller.signal,
        });
        if (!response.ok) {
          error = `n8n answered HTTP ${response.status}.`;
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    await ctx.runMutation(internal.outbox.recordAttempt, { outboxId, error });
  },
});

export const recordAttempt = internalMutation({
  args: { outboxId: v.id("outbox"), error: v.union(v.string(), v.null()) },
  handler: async (ctx, { outboxId, error }) => {
    const row = await ctx.db.get("outbox", outboxId);
    if (row === null || row.status !== "pending") {
      return;
    }
    const attempts = row.attempts + 1;
    // The wait before the next attempt; none after the last one.
    const delay = RETRY_DELAYS_MS[attempts - 1];
    if (error === null) {
      await ctx.db.patch("outbox", outboxId, {
        status: "delivered",
        attempts,
        nextAttemptAt: undefined,
        lastError: undefined,
      });
    } else if (delay === undefined) {
      await ctx.db.patch("outbox", outboxId, {
        status: "failed",
        attempts,
        nextAttemptAt: undefined,
        lastError: error,
      });
    } else {
      await ctx.db.patch("outbox", outboxId, {
        attempts,
        nextAttemptAt: Date.now() + delay,
        lastError: error,
      });
      await ctx.scheduler.runAfter(delay, internal.outbox.deliver, { outboxId });
    }
  },
});
