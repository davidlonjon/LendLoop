import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { MAX_AGE_SECONDS, signatureHeaders, verifySignature } from "./lib/signing";
import type { Id } from "./_generated/dataModel";
import { allItems, first, freezeToday, neighborhood, pageOf, setToday } from "./test.fixtures";

freezeToday();

const N8N_URL = "http://n8n.test/webhook/lendloop-notification";
const TO_N8N = "convex-to-n8n-test-secret";
const FROM_N8N = "n8n-to-convex-test-secret";

beforeEach(() => {
  vi.stubEnv("N8N_WEBHOOK_URL", N8N_URL);
  vi.stubEnv("CONVEX_TO_N8N_SECRET", TO_N8N);
  vi.stubEnv("N8N_TO_CONVEX_SECRET", FROM_N8N);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type World = Awaited<ReturnType<typeof neighborhood>>;

/** Stands in for n8n's webhook. Each call takes the next outcome; the last repeats. */
function fakeN8n(outcomes: Array<"ok" | "down" | number>) {
  const calls: {
    url: string;
    body: string;
    headers: Headers;
    redirect: RequestRedirect | undefined;
    at: number;
  }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: String(init.body),
        headers: new Headers(init.headers),
        redirect: init.redirect,
        at: Date.now(),
      });
      const outcome = outcomes[Math.min(calls.length - 1, outcomes.length - 1)];
      if (outcome === "down") {
        throw new TypeError("fetch failed");
      }
      return new Response("", { status: outcome === "ok" ? 200 : outcome });
    }),
  );
  return calls;
}

/** A request from n8n to one of Convex's endpoints, signed unless told otherwise. */
async function fromN8n(
  t: World["t"],
  path: string,
  {
    body,
    secret = FROM_N8N,
    at = Date.now(),
  }: { body?: unknown; secret?: string; at?: number } = {},
) {
  const raw = body === undefined ? "" : JSON.stringify(body);
  return await t.fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(await signatureHeaders(secret, raw, at)) },
    body: body === undefined ? undefined : raw,
  });
}

const overdueList = async (t: World["t"]) => await (await fromN8n(t, "/n8n/overdue-loans")).json();
const events = async (t: World["t"]) =>
  await t.run((ctx) => ctx.db.query("automationEvents").collect());
const outboxRows = async (t: World["t"]) => await t.run((ctx) => ctx.db.query("outbox").collect());
const outboxRow = async (t: World["t"], id: Id<"outbox">) =>
  await t.run((ctx) => ctx.db.get("outbox", id));

/** Ends a row's scheduled attempt without a result, as a backend restart mid-delivery would. */
async function stopAttempt(t: World["t"], id: Id<"outbox">) {
  await t.run(async (ctx) => {
    const row = await ctx.db.get("outbox", id);
    if (row?.deliveryJobId === undefined) {
      throw new Error("The row has no scheduled attempt.");
    }
    await ctx.scheduler.cancel(row.deliveryJobId);
  });
}

/** Bob's pending request, inserted directly so that approving it is the only notification. */
async function approveBobsRequest(world: World) {
  const request = await world.insertLoan({
    borrower: "bob",
    startDate: "2026-11-15",
    endDate: "2026-11-17",
    status: "pending",
  });
  await world.alice.mutation(api.loans.approve, { loanId: request });
  const row = first(await outboxRows(world.t));
  return { request, row };
}

describe("RULE-013: when a loan is overdue", () => {
  test("the scenario: the overdue list on 2026-11-10 holds a loan that ended the day before", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    const endsToday = await insertLoan({
      borrower: "carol",
      startDate: "2026-11-10",
      endDate: "2026-11-10",
      status: "approved",
    });

    expect((await overdueList(t)).map((l: { loanId: string }) => l.loanId)).toEqual([late]);
    setToday("2026-11-11");
    expect((await overdueList(t)).map((l: { loanId: string }) => l.loanId)).toEqual([
      late,
      endsToday,
    ]);
  });

  test("returned, pending and declined requests are never overdue; a removed tool's loan still is", async () => {
    const { t, alice, drill, insertLoan } = await neighborhood();
    for (const status of ["returned", "pending", "declined"] as const) {
      await insertLoan({
        borrower: "carol",
        startDate: "2026-11-01",
        endDate: "2026-11-02",
        status,
      });
    }
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    await alice.mutation(api.tools.remove, { toolId: drill });
    expect((await overdueList(t)).map((l: { loanId: string }) => l.loanId)).toEqual([late]);
  });
});

describe("RULE-015: messages carry only what the receiver needs", () => {
  test("the scenario: the webhook payload for Bob's approval says nothing about Alice", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    const { row } = await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(calls).toHaveLength(1);
    expect(JSON.parse(first(calls).body)).toEqual({
      eventId: row._id,
      type: "request_approved",
      recipientEmail: "bob@example.com",
      recipientFirstName: "Bob",
      toolName: "Drill",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    expect(first(calls).body).not.toMatch(/alice/i);
  });

  test("the payload goes to n8n's address only: Convex doesn't follow a redirect", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);

    // With "error", fetch fails on a 3xx instead of sending the signed body,
    // with Bob's email, to wherever the redirect points.
    expect(first(calls).redirect).toBe("error");
  });

  test("the overdue list holds the loan ID, the borrower's email and first name, the tool name and the end date", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    expect(await overdueList(t)).toEqual([
      {
        loanId: late,
        borrowerEmail: "bob@example.com",
        borrowerFirstName: "Bob",
        toolName: "Drill",
        endDate: "2026-11-09",
      },
    ]);
  });
});

describe("RULE-016: every request between Convex and n8n is signed", () => {
  test("the scenario: a genuine request captured yesterday and a forged one are both rejected", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    const writeBack = { key: `reminder:${late}:2026-11-10`, kind: "reminder", loanId: late };

    const captured = await fromN8n(t, "/n8n/automation-events", {
      body: writeBack,
      at: Date.now() - 86_400_000,
    });
    const forged = await fromN8n(t, "/n8n/automation-events", {
      body: writeBack,
      secret: "guessed",
    });
    expect([captured.status, forged.status]).toEqual([401, 401]);
    expect(await events(t)).toEqual([]);

    const list = await fromN8n(t, "/n8n/overdue-loans", { secret: "guessed" });
    expect(list.status).toBe(401);
    expect(await list.text()).not.toContain("bob");
  });

  test("a missing signature or a body changed after signing is rejected", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    expect((await t.fetch("/n8n/overdue-loans", { method: "GET" })).status).toBe(401);

    const signed = JSON.stringify({
      key: `reminder:${late}:2026-11-10`,
      kind: "reminder",
      loanId: late,
    });
    const tampered = signed.replace("2026-11-10", "2026-11-11");
    const response = await t.fetch("/n8n/automation-events", {
      method: "POST",
      headers: await signatureHeaders(FROM_N8N, signed),
      body: tampered,
    });
    expect(response.status).toBe(401);
    expect(await events(t)).toEqual([]);
  });

  test("timestamps are accepted within five minutes either way, and no further", async () => {
    const body = "{}";
    const now = Date.now();
    const at = async (offsetSeconds: number) => {
      const headers = await signatureHeaders(FROM_N8N, body, now + offsetSeconds * 1000);
      return await verifySignature({
        secret: FROM_N8N,
        timestamp: headers["X-LendLoop-Timestamp"],
        signature: headers["X-LendLoop-Signature"],
        body,
        now,
      });
    };
    expect(await at(-(MAX_AGE_SECONDS - 10))).toBe("ok");
    expect(await at(MAX_AGE_SECONDS - 10)).toBe("ok");
    expect(await at(-(MAX_AGE_SECONDS + 10))).toBe("expired");
    expect(await at(MAX_AGE_SECONDS + 10)).toBe("expired");
  });

  test("without its secret, Convex refuses every request from n8n", async () => {
    const { t } = await neighborhood();
    vi.stubEnv("N8N_TO_CONVEX_SECRET", "");
    expect((await fromN8n(t, "/n8n/overdue-loans")).status).toBe(503);
  });

  test("Convex signs what it sends to n8n with its own secret, over the exact body", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);

    const { url, body, headers } = first(calls);
    expect(url).toBe(N8N_URL);
    const check = (secret: string) =>
      verifySignature({
        secret,
        timestamp: headers.get("X-LendLoop-Timestamp"),
        signature: headers.get("X-LendLoop-Signature"),
        body,
      });
    expect(await check(TO_N8N)).toBe("ok");
    expect(await check(FROM_N8N)).toBe("invalid");
  });
});

describe("RULE-017: retries create no duplicates", () => {
  test("the scenario: a retried write-back keeps one record, and a rerun leaves Bob out", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    const writeBack = { key: `reminder:${late}:2026-11-10`, kind: "reminder", loanId: late };

    const first = await fromN8n(t, "/n8n/automation-events", { body: writeBack });
    const retry = await fromN8n(t, "/n8n/automation-events", { body: writeBack });
    expect([await first.json(), await retry.json()]).toEqual([
      { result: "recorded" },
      { result: "duplicate" },
    ]);
    expect(await events(t)).toHaveLength(1);
    expect(await overdueList(t)).toEqual([]);

    setToday("2026-11-11");
    expect(await overdueList(t)).toHaveLength(1);
  });

  test("a notification write-back is keyed by its event ID and recorded once against the loan", async () => {
    const world = await neighborhood();
    const { request, row } = await approveBobsRequest(world);
    const writeBack = { key: row._id, kind: "notification" };
    await fromN8n(world.t, "/n8n/automation-events", { body: writeBack });
    await fromN8n(world.t, "/n8n/automation-events", { body: writeBack });
    expect(await events(world.t)).toEqual([
      expect.objectContaining({ key: row._id, kind: "notification", loanId: request }),
    ]);
  });

  test("malformed write-backs are refused and store nothing", async () => {
    const { t, insertLoan } = await neighborhood();
    const late = await insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    const other = await insertLoan({
      borrower: "carol",
      startDate: "2026-11-01",
      endDate: "2026-11-02",
      status: "approved",
    });
    const bad = [
      { key: `reminder:${other}:2026-11-10`, kind: "reminder", loanId: late },
      { key: `reminder:${late}:yesterday`, kind: "reminder", loanId: late },
      { key: "not-an-event-id", kind: "notification" },
      { key: "failure:1", kind: "failure" },
      { key: "x", kind: "shout" },
      "failure:1",
      [{ key: "failure:2", kind: "failure", detail: "x" }],
      { kind: "failure", detail: "x" },
      { key: 3, kind: "failure", detail: "x" },
      { key: "failure:4", kind: "failure", detail: "x", loanId: null },
      { key: "failure:5", kind: "failure", detail: "x", extra: true },
    ];
    for (const body of bad) {
      expect(
        (await fromN8n(t, "/n8n/automation-events", { body })).status,
        JSON.stringify(body),
      ).toBe(400);
    }
    expect(await events(t)).toEqual([]);
  });
});

describe("RULE-018: failures are retried, then made visible", () => {
  test("the scenario: with n8n stopped, Convex retries with growing delays, then marks the delivery failed", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["down"]);
    const { row } = await approveBobsRequest(world);
    const after = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      await world.t.finishInProgressScheduledFunctions();
    };

    await after(1000);
    expect(calls).toHaveLength(1);
    // Each retry comes after its delay, give or take a second: 10 s, 1 min,
    // 5 min, 30 min.
    for (const [i, seconds] of [10, 60, 300, 1800].entries()) {
      await after(seconds * 1000 - 2000);
      expect(calls).toHaveLength(i + 1);
      await after(2000);
      expect(calls).toHaveLength(i + 2);
    }
    await after(24 * 60 * 60 * 1000);
    expect(calls).toHaveLength(5);
    expect(await world.t.run((ctx) => ctx.db.get("outbox", row._id))).toMatchObject({
      status: "failed",
      attempts: 5,
      lastError: "fetch failed",
    });
  });

  test("if n8n comes back in time, the same event is delivered", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["down", 503, "ok"]);
    const { row } = await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(calls).toHaveLength(3);
    expect(new Set(calls.map((call) => JSON.parse(call.body).eventId))).toEqual(new Set([row._id]));
    const delivered = await world.t.run((ctx) => ctx.db.get("outbox", row._id));
    expect(delivered).toMatchObject({ status: "delivered", attempts: 3 });
    expect(delivered?.lastError).toBeUndefined();
  });

  test("an attempt that stops before recording its result counts as failed, and is retried", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    const { row } = await approveBobsRequest(world);
    await stopAttempt(world.t, row._id);

    await world.t.mutation(internal.outbox.sweepStuckDeliveries, {});
    expect(await outboxRow(world.t, row._id)).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "The delivery attempt stopped before it recorded a result.",
    });
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toHaveLength(1);
    expect(await outboxRow(world.t, row._id)).toMatchObject({ status: "delivered", attempts: 2 });
  });

  test("a stopped last attempt marks the delivery failed", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    const { row } = await approveBobsRequest(world);
    await world.t.run((ctx) => ctx.db.patch("outbox", row._id, { attempts: 4 }));
    await stopAttempt(world.t, row._id);

    await world.t.mutation(internal.outbox.sweepStuckDeliveries, {});
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toHaveLength(0);
    expect(await outboxRow(world.t, row._id)).toMatchObject({ status: "failed", attempts: 5 });
  });

  test("the sweep leaves attempts that are waiting or done alone", async () => {
    const world = await neighborhood();
    const calls = fakeN8n(["ok"]);
    const { row } = await approveBobsRequest(world);

    // A row from before attempts kept their job ID is not the sweep's to judge.
    const older = await world.t.run(
      async (ctx) =>
        await ctx.db.insert("outbox", {
          loanId: row.loanId,
          type: row.type,
          payload: row.payload,
          status: "pending",
          attempts: 0,
        }),
    );

    await world.t.mutation(internal.outbox.sweepStuckDeliveries, {});
    expect(await outboxRow(world.t, row._id)).toMatchObject({ status: "pending", attempts: 0 });
    expect(await outboxRow(world.t, older)).toMatchObject({ status: "pending", attempts: 0 });
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    await world.t.mutation(internal.outbox.sweepStuckDeliveries, {});
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toHaveLength(1);
    expect(await outboxRow(world.t, row._id)).toMatchObject({ status: "delivered", attempts: 1 });
  });

  test("a missing webhook address fails visibly instead of silently", async () => {
    const world = await neighborhood();
    vi.stubEnv("N8N_WEBHOOK_URL", "");
    const calls = fakeN8n(["ok"]);
    const { row } = await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(calls).toHaveLength(0);
    expect(await world.t.run((ctx) => ctx.db.get("outbox", row._id))).toMatchObject({
      status: "failed",
      lastError: "N8N_WEBHOOK_URL or CONVEX_TO_N8N_SECRET is not set in Convex.",
    });
  });

  test("a write-back Convex fails to record is answered 500 and logged", async () => {
    const { t } = await neighborhood();
    // Two rows with one key make the duplicate check throw, as any fault
    // inside Convex would.
    await t.run(async (ctx) => {
      for (const n of [1, 2]) {
        await ctx.db.insert("automationEvents", {
          key: "failure:9",
          kind: "failure",
          detail: `${n}`,
        });
      }
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = { key: "failure:9", kind: "failure", detail: "Overdue reminders · timeout" };

    const response = await fromN8n(t, "/n8n/automation-events", { body });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Convex couldn't record the event. Try again.",
    });
    expect(logged).toHaveBeenCalledWith("Recording an automation event failed:", expect.any(Error));
    logged.mockRestore();
  });

  test("an overdue loan without today's reminder at 09:20 is reported once, as a missed run", async () => {
    const world = await neighborhood();
    const late = await world.insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });

    await world.t.mutation(internal.automation.checkReminders, {});
    await world.t.mutation(internal.automation.checkReminders, {});
    expect(await events(world.t)).toEqual([
      expect.objectContaining({
        key: "failure:reminders:2026-11-10",
        kind: "failure",
        detail:
          "LendLoop: Overdue reminders · 1 overdue loan had no reminder by 09:20 UTC. Check that n8n is running, then run the workflow by hand.",
      }),
    ]);
    expect(JSON.stringify(await events(world.t))).not.toContain(late);

    // The next day, once the reminder is sent, there is nothing to report.
    setToday("2026-11-11");
    const reminder = { key: `reminder:${late}:2026-11-11`, kind: "reminder", loanId: late };
    await fromN8n(world.t, "/n8n/automation-events", { body: reminder });
    await world.t.mutation(internal.automation.checkReminders, {});
    expect((await events(world.t)).filter((e) => e.kind === "failure")).toHaveLength(1);
  });

  test("with no overdue loan, a day without a reminder run reports nothing", async () => {
    const world = await neighborhood();
    await world.insertLoan({
      borrower: "bob",
      startDate: "2026-11-09",
      endDate: "2026-11-12",
      status: "approved",
    });
    await world.t.mutation(internal.automation.checkReminders, {});
    expect(await events(world.t)).toEqual([]);
  });

  test("the error workflow's report of a failed run is recorded", async () => {
    const { t } = await neighborhood();
    const failure = {
      key: "failure:4711",
      kind: "failure",
      detail: "Overdue reminders · Send email: connection refused",
    };
    expect((await fromN8n(t, "/n8n/automation-events", { body: failure })).status).toBe(200);
    expect(await events(t)).toEqual([
      expect.objectContaining({ kind: "failure", detail: failure.detail }),
    ]);
  });
});

describe("RULE-018: failures are shown to admins", () => {
  test("admins see retrying and failed deliveries, and failed n8n runs, without anyone's email", async () => {
    const world = await neighborhood();
    fakeN8n(["down"]);
    await approveBobsRequest(world);
    await vi.advanceTimersByTimeAsync(1000);
    await world.t.finishInProgressScheduledFunctions();

    expect(await world.dana.query(api.admin.summary, {})).toEqual({
      overdueLoans: 0,
      failedAutomations: 0,
      retryingDeliveries: 1,
    });
    const retrying = await world.dana.query(api.admin.listFailedAutomations, {});
    expect(retrying).toEqual([
      expect.objectContaining({
        source: "delivery",
        state: "retrying",
        summary: "Approval email to the borrower · Drill",
        // Dates apart, for the page to write in the app's format.
        dates: { startDate: "2026-11-15", endDate: "2026-11-17" },
        error: "fetch failed",
        attempts: "1 of 5",
      }),
    ]);

    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    const failure = {
      key: "failure:llOverdueRemind1:7:2026-11-10",
      kind: "failure",
      detail: "Overdue reminders · Send the reminder: timeout",
    };
    await fromN8n(world.t, "/n8n/automation-events", { body: failure });

    const failed = await world.dana.query(api.admin.listFailedAutomations, {});
    expect(failed.map((f) => [f.source, f.state, f.attempts])).toEqual([
      ["n8n", "failed", null],
      ["delivery", "failed", "5 of 5"],
    ]);
    expect(JSON.stringify(failed)).not.toContain("@");
    expect(await world.dana.query(api.admin.summary, {})).toEqual({
      overdueLoans: 0,
      failedAutomations: 2,
      retryingDeliveries: 0,
    });
    await expect(world.carol.query(api.admin.listFailedAutomations, {})).rejects.toThrow(
      "Only admins can do this.",
    );
  });

  test("an admin retries a failed delivery from its first attempt, and the retry is recorded", async () => {
    const world = await neighborhood();
    fakeN8n(["down"]);
    const { row } = await approveBobsRequest(world);
    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    const outbox = () => world.t.run((ctx) => ctx.db.get("outbox", row._id));
    expect(await outbox()).toMatchObject({ status: "failed", attempts: 5 });

    // Only admins, and only a failed delivery.
    await expect(
      world.carol.mutation(api.admin.retryDelivery, { outboxId: row._id }),
    ).rejects.toThrow("Only admins can do this.");

    const calls = fakeN8n(["ok"]);
    await world.dana.mutation(api.admin.retryDelivery, { outboxId: row._id });
    expect(await outbox()).toMatchObject({ status: "pending", attempts: 0 });
    expect(await world.dana.query(api.admin.listFailedAutomations, {})).toEqual([]);

    await world.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await outbox()).toMatchObject({ status: "delivered", attempts: 1 });
    // The same event ID, so n8n's write-back for it stays idempotent (RULE-017).
    expect(calls.map((call) => JSON.parse(call.body).eventId)).toEqual([row._id]);
    await expect(
      world.dana.mutation(api.admin.retryDelivery, { outboxId: row._id }),
    ).rejects.toThrow("Only a failed delivery can be retried.");

    // RULE-019: recorded, naming the recipient and the tool.
    const log = await pageOf(world.dana.query(api.admin.listAuditLog, { ...allItems }));
    expect(first(log)).toMatchObject({
      action: "delivery_retried",
      actorFirstName: "Dana",
      targetFirstName: "Bob",
      toolName: "Drill",
    });
  });

  test("with more than 50 deliveries retrying, admins see the newest", async () => {
    const world = await neighborhood();
    const loanId = await world.insertLoan({
      borrower: "bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved",
    });
    const payload = {
      recipientEmail: "bob@example.com",
      recipientFirstName: "Bob",
      startDate: "2026-11-15",
      endDate: "2026-11-17",
      status: "approved" as const,
    };
    await world.t.run(async (ctx) => {
      for (let i = 1; i <= 51; i++) {
        await ctx.db.insert("outbox", {
          loanId,
          type: "request_approved",
          payload: { ...payload, toolName: `Tool ${i}` },
          status: "pending",
          attempts: 1,
          lastError: "fetch failed",
        });
      }
    });

    const listed = await world.dana.query(api.admin.listFailedAutomations, {});
    expect(listed).toHaveLength(50);
    expect(first(listed).summary).toContain("Tool 51");
    expect(listed.some((item) => item.summary.endsWith("· Tool 1"))).toBe(false);
  });
});

describe("automation activity on each loan", () => {
  test("a sent notification and a sent reminder show on their loans, with the time, naming roles only", async () => {
    const world = await neighborhood();
    const { request, row } = await approveBobsRequest(world);
    await fromN8n(world.t, "/n8n/automation-events", {
      body: { key: row._id, kind: "notification" },
    });
    vi.advanceTimersByTime(60_000);
    const late = await world.insertLoan({
      borrower: "bob",
      startDate: "2026-11-05",
      endDate: "2026-11-09",
      status: "approved",
    });
    await fromN8n(world.t, "/n8n/automation-events", {
      body: { key: `reminder:${late}:2026-11-10`, kind: "reminder", loanId: late },
    });

    const mine = await pageOf(world.bob.query(api.loans.listMine, { ...allItems }));
    const activity = (id: string) => mine.find((l) => l._id === id)?.activity.map((a) => a.label);
    expect(activity(request)).toEqual(["Approval email sent to the borrower"]);
    expect(activity(late)).toEqual(["Overdue reminder sent"]);
    const incoming = first(
      await pageOf(world.alice.query(api.loans.listIncoming, { ...allItems })),
    );
    expect(first(incoming.activity).label).toBe("Overdue reminder sent");
    expect(Math.abs(first(incoming.activity).at - Date.now())).toBeLessThan(1000);
  });
});
