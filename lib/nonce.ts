import { headers } from "next/headers";

/**
 * The nonce proxy.ts puts in this request's Content-Security-Policy, for an
 * inline script of our own, as Clerk finds it for its scripts.
 */
export async function requestNonce(): Promise<string | undefined> {
  const list = await headers();
  return (
    list.get("x-nonce") ??
    /'nonce-([^']+)'/.exec(list.get("content-security-policy") ?? "")?.[1] ??
    undefined
  );
}
