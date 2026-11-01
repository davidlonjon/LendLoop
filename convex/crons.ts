import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// RULE-018: a delivery attempt that stopped before recording its result is
// counted as failed, and retried.
crons.interval("sweep stuck deliveries", { minutes: 5 }, internal.outbox.sweepStuckDeliveries);

export default crons;
