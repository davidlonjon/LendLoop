// Signed requests between Convex and n8n, in both directions (RULE-016,
// decision 0004). The sender computes HMAC-SHA256(secret, timestamp + "." +
// rawBody) and sends it as lowercase hex, with the Unix timestamp in seconds.

export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const MAX_AGE_SECONDS = 5 * 60;

const encoder = new TextEncoder();

async function hmacKey(secret: string, usage: "sign" | "verify") {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

export async function sign(secret: string, timestamp: string, body: string) {
  const mac = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret, "sign"),
    encoder.encode(`${timestamp}.${body}`),
  );
  return [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The two headers that sign `body` at the time `now` (milliseconds). */
export async function signatureHeaders(secret: string, body: string, now = Date.now()) {
  const timestamp = String(Math.floor(now / 1000));
  return {
    [TIMESTAMP_HEADER]: timestamp,
    [SIGNATURE_HEADER]: await sign(secret, timestamp, body),
  };
}

export type Verdict = "ok" | "missing" | "expired" | "invalid";

/**
 * Checks a request's signature before its content is used. Rejects a missing
 * header, a timestamp more than five minutes away from now in either
 * direction, and a signature that doesn't match the exact body received.
 */
export async function verifySignature({
  secret,
  timestamp,
  signature,
  body,
  now = Date.now(),
}: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  now?: number;
}): Promise<Verdict> {
  if (!timestamp || !signature) {
    return "missing";
  }
  if (!/^\d{1,12}$/.test(timestamp)) {
    return "invalid";
  }
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) {
    return "expired";
  }
  const hex = signature.toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    return "invalid";
  }
  const bytes = new Uint8Array(hex.match(/../g)!.map((pair) => parseInt(pair, 16)));
  // crypto.subtle.verify compares in constant time, so timing reveals nothing.
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret, "verify"),
    bytes,
    encoder.encode(`${timestamp}.${body}`),
  );
  return valid ? "ok" : "invalid";
}
