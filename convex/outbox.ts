import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { KEEP_RECIPIENT_MS, recordOutcome } from "./lib/outbox";
import { signatureHeaders } from "./lib/signing";

// Delivery of outbox rows to n8n's request notification webhook (decision
// 0005, RULE-018). Each attempt is an action, since mutations can't make
// HTTP calls; the retry policy is in lib/outbox.ts. Failed and retrying rows
// are shown to admins.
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
          // A redirect would resend the signed body, with the recipient's
          // email, to another address. n8n's webhook never redirects, so
          // one counts as a failed attempt.
          redirect: "error",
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
    await recordOutcome(ctx, row, error);
  },
});

/**
 * Run every five minutes (crons.ts). Convex runs a scheduled action at most
 * once, so an attempt that stops before recording its result (the action
 * failed, or the backend restarted mid-delivery) would leave its row pending
 * forever. The sweep counts such an attempt as failed, which schedules the
 * next one or marks the row failed (RULE-018). It reads each attempt's job, so
 * it never starts an attempt while another is waiting or running.
 */
export const sweepStuckDeliveries = internalMutation({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      // The oldest 100, far more than the deliveries normally in flight.
      .take(100);
    for (const row of pending) {
      // Rows written before attempts kept their job ID.
      if (row.deliveryJobId === undefined) {
        continue;
      }
      const job = await ctx.db.system.get("_scheduled_functions", row.deliveryJobId);
      if (job?.state.kind === "pending" || job?.state.kind === "inProgress") {
        continue;
      }
      await recordOutcome(ctx, row, "The delivery attempt stopped before it recorded a result.");
    }
    return null;
  },
});

// Rows cleared per run; a run that finds more schedules the next one.
const CLEAR_BATCH = 100;

/**
 * Run daily (crons.ts). Clears the recipient's email and first name from
 * notifications created more than 30 days ago that are delivered or failed,
 * keeping the type, status, tool name and dates, which the activity lines and
 * the admin view read (RULE-021). A row still being delivered keeps them.
 */
export const clearOldRecipients = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let more = false;
    for (const status of ["delivered", "failed"] as const) {
      const rows = await ctx.db
        .query("outbox")
        .withIndex("by_cleared_and_status", (q) =>
          q
            .eq("clearedAt", undefined)
            .eq("status", status)
            .lt("_creationTime", now - KEEP_RECIPIENT_MS),
        )
        .take(CLEAR_BATCH);
      for (const row of rows) {
        const { toolName, startDate, endDate, status: loanStatus } = row.payload;
        await ctx.db.patch("outbox", row._id, {
          payload: { toolName, startDate, endDate, status: loanStatus },
          clearedAt: now,
        });
      }
      more ||= rows.length === CLEAR_BATCH;
    }
    if (more) {
      await ctx.scheduler.runAfter(0, internal.outbox.clearOldRecipients, {});
    }
    return null;
  },
});
