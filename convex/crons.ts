import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// RULE-018: a delivery attempt that stopped before recording its result is
// counted as failed, and retried.
crons.interval("sweep stuck deliveries", { minutes: 5 }, internal.outbox.sweepStuckDeliveries);

// RULE-018: overdue loans still without today's reminder over an hour after n8n's
// 08:00 run are reported, since n8n doesn't catch up a run it missed.
crons.daily(
  "check today's reminders",
  { hourUTC: 9, minuteUTC: 20 },
  internal.automation.checkReminders,
);

// RULE-021: notifications forget their recipient after 30 days.
crons.daily(
  "clear old notification recipients",
  { hourUTC: 3, minuteUTC: 10 },
  internal.outbox.clearOldRecipients,
);

// RULE-006: photos uploaded but never saved with a listing are deleted a day later.
crons.daily(
  "delete unsaved photo uploads",
  { hourUTC: 3, minuteUTC: 40 },
  internal.photos.deleteUnsavedUploads,
);

export default crons;
