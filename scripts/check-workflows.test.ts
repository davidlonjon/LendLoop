// Run with: node --test scripts/check-workflows.test.ts
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { checkWorkflow, checkWorkflows, envValues } from "./check-workflows.ts";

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

test(".env values are read from quoted and export lines, without comments or short values", () => {
  const root = mkdtempSync(join(tmpdir(), "check-workflows-"));
  roots.push(root);
  writeFileSync(
    join(root, ".env"),
    [
      "# A comment that is long enough to look like a value",
      "PLAIN=plain-secret-value",
      'DOUBLE="double-quoted-value"',
      "SINGLE='single-quoted-value'",
      "export EXPORTED=exported-secret-value",
      'export BOTH="exported-and-quoted"',
      "  SPACED = spaced-secret-value  ",
      "SHORT=short",
      "",
    ].join("\n"),
  );
  assert.deepEqual(envValues(join(root, ".env")), [
    "plain-secret-value",
    "double-quoted-value",
    "single-quoted-value",
    "exported-secret-value",
    "exported-and-quoted",
    "spaced-secret-value",
  ]);
  assert.deepEqual(envValues(join(root, "missing.env")), []);
});

// The reminder workflow's own code, which writes the email.
test("the reminder email gives the due date as the app does, with the year only when it isn't this one", () => {
  const reminders = JSON.parse(
    readFileSync(new URL("../n8n/workflows/overdue-reminders.json", import.meta.url), "utf8"),
  ) as { nodes: { name: string; parameters: { jsCode?: string } }[] };
  const code = reminders.nodes.find((n) => n.name === "Write the reminder")?.parameters.jsCode;
  assert.ok(code);
  const write = new Function("$json", code) as (input: unknown) => {
    json: { to: string; subject: string; text: string };
  };
  const loan = (endDate: string) =>
    write({
      loanId: "l1",
      borrowerEmail: "bob@example.com",
      borrowerFirstName: "Bob",
      toolName: "Ladder",
      endDate,
    }).json;
  const thisYear = new Date().getUTCFullYear();
  assert.match(loan(`${thisYear}-10-31`).text, /was due back on Oct 31\./);
  assert.match(
    loan(`${thisYear - 1}-12-30`).text,
    new RegExp(`was due back on Dec 30, ${thisYear - 1}\\.`),
  );
  assert.equal(loan(`${thisYear}-10-31`).to, "bob@example.com");
});

// The error workflow's own code, run on a mail server's refusal, which quotes
// the recipient's address.
test("the error workflow's report quotes no email address (RULE-015)", () => {
  const handler = JSON.parse(
    readFileSync(new URL("../n8n/workflows/error-handler.json", import.meta.url), "utf8"),
  ) as { nodes: { name: string; parameters: { jsCode?: string } }[] };
  const code = handler.nodes.find((n) => n.name === "Describe the failure")?.parameters.jsCode;
  assert.ok(code);
  const describe = new Function("$json", code) as (input: unknown) => {
    json: { detail: string; body: string };
  };
  const report = describe({
    execution: {
      id: "41",
      lastNodeExecuted: "Send the email",
      error: {
        message:
          "Can't send mail - all recipients were rejected: 550 5.1.1 <bob@example.com>: Recipient address rejected",
      },
    },
    workflow: { id: "llRequestNotify1", name: "LendLoop: Request notification" },
  });
  assert.equal(
    report.json.detail,
    "LendLoop: Request notification · Send the email: Can't send mail - all recipients were rejected: 550 5.1.1 <address> Recipient address rejected",
  );
  assert.ok(!report.json.body.includes("@"));
});
