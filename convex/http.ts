import { httpRouter, type FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { AUTOMATION_KINDS } from "./lib/model";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "./lib/signing";

// The endpoints n8n calls, at Convex's HTTP actions address (port 3211
// locally). Every request is signed with N8N_TO_CONVEX_SECRET, and is
// rejected before its body is parsed or used if the signature is missing,
// wrong or more than five minutes old (RULE-016).

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** The raw body if the signature holds, otherwise the response to send back. */
async function verifiedBody(request: Request): Promise<{ body: string } | Response> {
  const secret = process.env.N8N_TO_CONVEX_SECRET;
  if (!secret) {
    console.error("N8N_TO_CONVEX_SECRET is not set in Convex.");
    return json({ error: "Not configured." }, 503);
  }
  const body = await request.text();
  const verdict = await verifySignature({
    secret,
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    signature: request.headers.get(SIGNATURE_HEADER),
    body,
  });
  if (verdict !== "ok") {
    // The reason goes to the Convex logs, not to the caller.
    console.warn(`Rejected a request to ${new URL(request.url).pathname}: signature ${verdict}.`);
    return json({ error: "Unauthorized." }, 401);
  }
  return { body };
}

type AutomationEvent = FunctionArgs<typeof internal.automation.recordEvent>;
const EVENT_FIELDS = new Set(["key", "kind", "loanId", "detail"]);
const EVENT_KINDS = new Set<string>(AUTOMATION_KINDS);

/**
 * Whether a write-back has the shape recordEvent's validator accepts. Checking
 * it here tells the caller's mistake (400) from a fault inside Convex (500),
 * since Convex reports a validator error as an ordinary error.
 */
function isAutomationEvent(value: unknown): value is AutomationEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const event = value as Record<string, unknown>;
  const optionalString = (field: unknown) => field === undefined || typeof field === "string";
  return (
    Object.keys(event).every((field) => EVENT_FIELDS.has(field)) &&
    typeof event.key === "string" &&
    typeof event.kind === "string" &&
    EVENT_KINDS.has(event.kind) &&
    optionalString(event.loanId) &&
    optionalString(event.detail)
  );
}

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const verified = await verifiedBody(request);
    if (verified instanceof Response) {
      return verified;
    }
    return json(await ctx.runQuery(internal.automation.overdueLoans, {}));
  }),
});

http.route({
  path: "/n8n/automation-events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const verified = await verifiedBody(request);
    if (verified instanceof Response) {
      return verified;
    }
    let event: unknown;
    try {
      event = JSON.parse(verified.body);
    } catch {
      return json({ error: "The body must be JSON." }, 400);
    }
    if (!isAutomationEvent(event)) {
      return json({ error: "The event doesn't have the expected fields." }, 400);
    }
    try {
      const result = await ctx.runMutation(internal.automation.recordEvent, event);
      return json({ result });
    } catch (e) {
      // recordEvent throws a ConvexError when the event breaks a rule.
      if (e instanceof ConvexError) {
        return json({ error: String(e.data) }, 400);
      }
      // Anything else is a fault in Convex, not in the event: it is logged,
      // and answered 500 to say so. n8n retries the request, then reports the
      // run as failed (RULE-018).
      console.error("Recording an automation event failed:", e);
      return json({ error: "Convex couldn't record the event. Try again." }, 500);
    }
  }),
});

export default http;
