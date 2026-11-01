// Run with: node --test scripts/check-workflows.test.ts
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { checkWorkflow, checkWorkflows } from "./check-workflows.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const signer = {
  name: "Sign",
  type: "n8n-nodes-base.crypto",
  parameters: { action: "hmac", value: "={{ $json.timestamp }}.{{ $json.body }}" },
  credentials: { crypto: { id: "llN8nToConvexKey", name: "LendLoop: n8n to Convex signing" } },
};
const workflow = (changes: Record<string, unknown> = {}) => ({
  id: "llRequestNotify1",
  name: "Example",
  nodes: [signer],
  pinData: {},
  settings: { saveDataSuccessExecution: "none", errorWorkflow: "llErrorHandler01" },
  ...changes,
});

test("a clean workflow passes", () => {
  assert.deepEqual(checkWorkflow("w.json", workflow()), []);
});

test("pinned data, kept run data and a missing error workflow are reported", () => {
  const errors = checkWorkflow(
    "w.json",
    workflow({ pinData: { Sign: [{ json: { email: "bob@example.com" } }] }, settings: {} }),
  );
  assert.equal(errors.length, 3);
});

test("a secret in a parameter or in a credential reference is reported", () => {
  const inParameter = {
    ...signer,
    parameters: { action: "hmac", value: "a".repeat(8) + "0123456789abcdef".repeat(3) },
  };
  const inCredential = {
    ...signer,
    credentials: { crypto: { id: "llN8nToConvexKey", name: "x", data: { hmacSecret: "s" } } },
  };
  assert.match(
    checkWorkflow("w.json", workflow({ nodes: [inParameter] })).join(),
    /looks like a secret/,
  );
  assert.match(
    checkWorkflow("w.json", workflow({ nodes: [inCredential] })).join(),
    /holds credential data/,
  );
});

test("signing without a credential, or with an unknown one, is reported", () => {
  const bare = { ...signer, credentials: undefined };
  const unknown = { ...signer, credentials: { crypto: { id: "somethingElse", name: "x" } } };
  assert.match(
    checkWorkflow("w.json", workflow({ nodes: [bare] })).join(),
    /signs without a credential/,
  );
  assert.match(
    checkWorkflow("w.json", workflow({ nodes: [unknown] })).join(),
    /unknown crypto credential/,
  );
});

test("a value from .env found in a workflow is reported, and the error workflow must exist", () => {
  const root = mkdtempSync(join(tmpdir(), "check-workflows-"));
  roots.push(root);
  mkdirSync(join(root, "n8n/workflows"), { recursive: true });
  writeFileSync(join(root, ".env"), "N8N_TO_CONVEX_SECRET=not-hex-but-secret-value\n");
  const leaked = workflow({
    name: "Leaky",
    nodes: [{ ...signer, notes: "not-hex-but-secret-value" }],
  });
  writeFileSync(join(root, "n8n/workflows/leaky.json"), JSON.stringify(leaked));
  const { errors } = checkWorkflows(root);
  assert.ok(errors.some((e) => e.includes("contains a value from .env")));
  assert.ok(errors.some((e) => e.includes("llErrorHandler01 is missing")));
});
