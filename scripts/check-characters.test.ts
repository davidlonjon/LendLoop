// Run with: node --test scripts/check-characters.test.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkCharacters, hiddenCharacters } from "./check-characters.ts";

test("text, tabs, both line endings, escapes, accents, other scripts and emoji pass", () => {
  const text = 'const a = "\\u202E";\r\n\tZoë, ドリル, مثقاب, 👩‍🔧\n';
  assert.deepEqual(hiddenCharacters("a.ts", text), []);
});

test("control and direction characters are reported with their line and column", () => {
  assert.deepEqual(hiddenCharacters("a.ts", "ok\nx\u202Ey\u0007\n\u2066\u0085"), [
    "a.ts:2:2: U+202E",
    "a.ts:2:4: U+0007",
    "a.ts:3:1: U+2066",
    "a.ts:3:2: U+0085",
  ]);
});

test("every file git tracks is checked, except images and fonts", () => {
  const root = mkdtempSync(join(tmpdir(), "check-characters-"));
  try {
    writeFileSync(join(root, "clean.ts"), "export const a = 1;\n");
    writeFileSync(join(root, "hidden.md"), "Read \u202Ethis\n");
    writeFileSync(join(root, "image.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x1b]));
    writeFileSync(join(root, "untracked.ts"), "\u202E\n");
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "clean.ts", "hidden.md", "image.png"], { cwd: root });
    const { errors } = checkCharacters(root);
    assert.deepEqual(errors, ["hidden.md:1:6: U+202E"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
