// Run with: node --test scripts/check-docs.test.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import { anchors, checkDocs } from "./check-docs.ts";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const RULES = '# Rules\n\n<a id="rule-001"></a>\n\n## RULE-001 — Example\n\nText.\n';
const SCENARIOS =
  '# Scenarios\n\n<a id="scenario-rule-001"></a>\n\n## Example for RULE-001\n\nText.\n';
const INDEX_ROW =
  "| RULE-001 | active | [Rule](rules.md#rule-001) | [Scenario](scenarios.md#scenario-rule-001) | — |";

/** A minimal valid project; `files` adds or replaces files (null removes one). */
function project(files: Record<string, string | null> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "check-docs-"));
  roots.push(root);
  const base: Record<string, string | null> = {
    "README.md": "# Project\n\nSee [verification](docs/verification.md#verification).\n",
    "AGENTS.md": "# Agents\n\nRead [notes](NOTES.md).\n",
    "NOTES.md": "# Notes\n",
    "docs/verification.md": "# Verification\n",
    "docs/workflow.md": "# Workflow\n\nOwner of [rules](rules.md#rule-001).\n",
    "docs/rules.md": RULES,
    "docs/scenarios.md": SCENARIOS,
    "docs/behaviors.md": `# Index\n\n| ID | Status | Rule | Scenario | Tests |\n|---|---|---|---|---|\n${INDEX_ROW}\n`,
    ...files,
  };
  for (const [name, content] of Object.entries(base)) {
    if (content === null) continue;
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return root;
}

function errorsFor(files: Record<string, string | null>): string[] {
  return checkDocs(project(files)).errors;
}

test("a valid project passes and is counted", () => {
  const { errors, summary } = checkDocs(project());
  assert.deepEqual(errors, []);
  assert.match(
    summary,
    /8 Markdown files, 5 links, 1 active behavior rules, 0 registered archive files/,
  );
});

test("a missing core file is reported, along with links to it", () => {
  assert.deepEqual(errorsFor({ "docs/verification.md": null }), [
    "Missing required core file: docs/verification.md",
    "README.md:3: missing local target: docs/verification.md#verification",
  ]);
});

test("broken files and anchors are reported with their line", () => {
  const errors = errorsFor({
    "NOTES.md": "# Notes\n\n[gone](nowhere.md)\n[bad](docs/rules.md#nope)\n",
  });
  assert.deepEqual(errors, [
    "NOTES.md:3: missing local target: nowhere.md",
    "NOTES.md:4: missing anchor: docs/rules.md#nope",
  ]);
});

test("links may not leave the repository", () => {
  assert.deepEqual(errorsFor({ "NOTES.md": "[out](../elsewhere.md)\n" }), [
    "NOTES.md:1: local link leaves repository: ../elsewhere.md",
  ]);
});

test("links in code and external links are ignored", () => {
  const notes = "```md\n[x](missing.md)\n```\n`[y](missing.md)`\n[web](https://example.com/a.md)\n";
  assert.deepEqual(errorsFor({ "NOTES.md": notes }), []);
});

test("reference-style links resolve or are reported", () => {
  assert.deepEqual(errorsFor({ "NOTES.md": "[ok][notes] [lost][nope]\n\n[notes]: NOTES.md\n" }), [
    "NOTES.md:1: unresolved MISSING_REFERENCE:nope",
  ]);
});

test("duplicate explicit anchors are reported", () => {
  assert.deepEqual(errorsFor({ "NOTES.md": '<a id="x"></a>\n<a id="x"></a>\n' }), [
    "NOTES.md: duplicate explicit anchor: x",
  ]);
});

test("heading slugs follow GitHub, including repeats", () => {
  const found = anchors("# Café, `code` & more\n## Same\n## Same\n");
  assert.ok(found.has("café-code--more"));
  assert.ok(found.has("same") && found.has("same-1"));
});

test("behavior rows need a known status and both references", () => {
  const index = (row: string) => ({ "docs/behaviors.md": `# Index\n\n${row}\n` });
  assert.deepEqual(errorsFor(index("| RULE-001 | draft | x | y | — |")), [
    "RULE-001: expected status active/retired and five columns",
  ]);
  assert.deepEqual(errorsFor(index("| RULE-001 | active | [Rule](rules.md#rule-001) | — | — |")), [
    "RULE-001: expected one authoritative scenario link",
  ]);
  assert.deepEqual(errorsFor(index("| RULE-001 | retired | — | — | — |")), [
    "RULE-001: retired ID needs a reason or replacement",
  ]);
  assert.deepEqual(errorsFor(index(`${INDEX_ROW}\n${INDEX_ROW}`)), [
    "Duplicate behavior ID: RULE-001",
  ]);
});

test("a behavior reference needs a unique explicit anchor", () => {
  const errors = errorsFor({ "docs/rules.md": "# Rules\n\n## RULE-001 — Example\n" });
  assert.deepEqual(errors, [
    "docs/behaviors.md:5: missing anchor: rules.md#rule-001",
    "docs/workflow.md:3: missing anchor: rules.md#rule-001",
    "RULE-001: missing unique rule anchor",
  ]);
});

test("source archives must match their registered checksum", () => {
  const brief = "original text\n";
  const sha = createHash("sha256").update(brief).digest("hex");
  const sources = (manifest: object, raw: Record<string, string>) => ({
    "docs/sources/manifest.json": JSON.stringify(manifest),
    ...Object.fromEntries(
      Object.entries(raw).map(([name, text]) => [`docs/sources/raw/${name}`, text]),
    ),
  });
  const valid = checkDocs(
    project(sources({ files_sha256: { "raw/brief.md": sha } }, { "brief.md": brief })),
  );
  assert.deepEqual(valid.errors, []);
  assert.match(valid.summary, /1 registered archive files/);

  assert.deepEqual(
    errorsFor(sources({ files_sha256: { "raw/brief.md": sha } }, { "brief.md": "edited\n" })),
    ["Archive checksum mismatch: raw/brief.md"],
  );
  assert.deepEqual(errorsFor(sources({ files_sha256: {} }, { "extra.md": "x" })), [
    "Unregistered archive file: docs/sources/raw/extra.md",
  ]);
  assert.deepEqual(errorsFor(sources({ files_sha256: { "../NOTES.md": sha } }, {})), [
    "Cannot validate source manifest: Archive entry must stay under docs/sources/raw: ../NOTES.md",
  ]);
});
