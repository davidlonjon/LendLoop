import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "./lib/signing";

// The endpoints n8n calls, at Convex's HTTP actions address (port 3211
// locally). Every request is signed with N8N_TO_CONVEX_SECRET, and is
// rejected before its content is read if the signature is missing, wrong or
// more than five minutes old (RULE-016).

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
    try {
      // The mutation's argument validator rejects any other shape.
      const result = await ctx.runMutation(internal.automation.recordEvent, event as never);
      return json({ result });
    } catch (e) {
      const message =
        e instanceof ConvexError ? String(e.data) : "The event doesn't have the expected fields.";
      return json({ error: message }, 400);
    }
  }),
});

export default http;
