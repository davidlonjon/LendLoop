// Run with: node --test scripts/setup.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { convexVariables, frontendApiUrl, parseEnv, withSecrets } from "./setup.ts";

// Built here rather than written out, so no file holds anything shaped like a key.
const key = (kind: string, host: string) =>
  `pk_${kind}_${Buffer.from(host + "$").toString("base64")}`;

test("the Frontend API URL comes from the publishable key", () => {
  assert.equal(
    frontendApiUrl(key("test", "intent-lamprey-2466.clerk.accounts.dev")),
    "https://intent-lamprey-2466.clerk.accounts.dev",
  );
  assert.equal(frontendApiUrl(key("live", "clerk.example.com")), "https://clerk.example.com");
});

test("anything else is refused", () => {
  for (const wrong of [
    "",
    "pk_test_",
    key("test", "not a host"),
    key("test", "localhost"),
    key("other", "app.clerk.accounts.dev"),
    `sk_test_${Buffer.from("app.clerk.accounts.dev$").toString("base64")}`,
    `pk_test_${Buffer.from("app.clerk.accounts.dev").toString("base64")}`,
  ]) {
    assert.throws(() => frontendApiUrl(wrong), /isn't a Clerk publishable key/, wrong);
  }
});

test(".env lines are read with or without quotes and export", () => {
  const env = parseEnv("# a comment\nA=1\nexport B=\"two words\"\nC='3'\n  D = 4  \nnot a line\n");
  assert.deepEqual(
    [...env],
    [
      ["A", "1"],
      ["B", "two words"],
      ["C", "3"],
      ["D", "4"],
    ],
  );
});

test("Convex keeps the secrets it has and gets new ones otherwise", () => {
  const kept = convexVariables(
    key("test", "app.clerk.accounts.dev"),
    new Map([["CONVEX_TO_N8N_SECRET", "existing"]]),
  );
  assert.equal(kept.get("CLERK_FRONTEND_API_URL"), "https://app.clerk.accounts.dev");
  assert.equal(kept.get("N8N_WEBHOOK_URL"), "http://localhost:5678/webhook/lendloop-notification");
  assert.equal(kept.get("CONVEX_TO_N8N_SECRET"), "existing");
  assert.match(kept.get("N8N_TO_CONVEX_SECRET") ?? "", /^[0-9a-f]{64}$/);

  const fresh = convexVariables(key("test", "app.clerk.accounts.dev"), new Map());
  assert.notEqual(fresh.get("CONVEX_TO_N8N_SECRET"), fresh.get("N8N_TO_CONVEX_SECRET"));
});

test(".env gets the two secrets and keeps its other lines", () => {
  const variables = new Map([
    ["CONVEX_TO_N8N_SECRET", "one"],
    ["N8N_TO_CONVEX_SECRET", "two"],
  ]);
  assert.equal(withSecrets("", variables), "CONVEX_TO_N8N_SECRET=one\nN8N_TO_CONVEX_SECRET=two\n");
  assert.equal(
    withSecrets("# mine\nCOMPOSE_PROJECT_NAME=x\nCONVEX_TO_N8N_SECRET=old\n\n", variables),
    "# mine\nCOMPOSE_PROJECT_NAME=x\nCONVEX_TO_N8N_SECRET=one\nN8N_TO_CONVEX_SECRET=two\n",
  );
});
