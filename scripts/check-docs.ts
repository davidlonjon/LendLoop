// Read-only checks for the root and docs/ Markdown: required files, local links and
// anchors, the behavior rule index and the source archive checksums.
// Runs with Node 22.18+ (built-in TypeScript support), no dependencies, no network.
// Ported from the Python checker of the project blueprint (v1.0.0).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REQUIRED = [
  "README.md",
  "AGENTS.md",
  "SPEC.md",
  "docs/current-state.md",
  "docs/workflow.md",
  "scripts/check-docs.ts",
];

const INLINE_LINK = /!?\[([^\]\n]*)\]\(\s*(<[^>\n]+>|[^)\n]+)\)/g;
const EXPLICIT_ID = /<a\s+id=["']([^"']+)["']\s*><\/a>/g;
const SHA256 = /^[0-9a-f]{64}$/;

export interface CheckResult {
  errors: string[];
  summary: string;
}

/** Blank out fenced and inline code, keeping line numbers useful. */
export function visibleMarkdown(text: string): string {
  const result: string[] = [];
  let fence: string | null = null;
  for (const line of text.split(/(?<=\n)/)) {
    const match = /^\s*(`{3,}|~{3,})/.exec(line);
    if (match) {
      const token = match[1]!;
      if (fence === null) fence = token;
      else if (token[0] === fence[0] && token.length >= fence.length) fence = null;
      result.push("\n");
    } else {
      result.push(fence ? "\n" : line);
    }
  }
  return result.join("").replace(/(`+).*?\1/g, "");
}

function linkTarget(raw: string): string {
  const value = raw.trim();
  if (value.startsWith("<")) return value.slice(1, value.indexOf(">"));
  // Drop an optional link title. Paths with spaces should use <...>.
  return value.split(/\s+["']/, 1)[0]!.trim();
}

/** Inline links and reference-style links, with their offset in the text. */
export function links(text: string): Array<[number, string]> {
  const found: Array<[number, string]> = [];
  for (const m of text.matchAll(INLINE_LINK)) found.push([m.index, linkTarget(m[2]!)]);
  const definitions = new Map<string, string>();
  for (const m of text.matchAll(/^\s*\[([^\]]+)\]:\s*(.+)$/gm)) {
    definitions.set(m[1]!.trim().toLowerCase(), linkTarget(m[2]!));
  }
  for (const m of text.matchAll(/!?\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
    const key = (m[2] || m[1]!).trim().toLowerCase();
    found.push([m.index, definitions.get(key) ?? "MISSING_REFERENCE:" + key]);
  }
  return found;
}

/** Explicit <a id> anchors plus GitHub-style heading slugs. */
export function anchors(text: string): Set<string> {
  const result = new Set<string>();
  for (const m of text.matchAll(EXPLICIT_ID)) result.add(m[1]!);
  const counts = new Map<string, number>();
  for (const m of text.matchAll(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const heading = m[1]!.replace(INLINE_LINK, (_, label: string) => label).replace(/<[^>]*>/g, "");
    const slug = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_\- ]/gu, "")
      .replaceAll(" ", "-");
    const suffix = counts.get(slug) ?? 0;
    counts.set(slug, suffix + 1);
    result.add(suffix ? `${slug}-${suffix}` : slug);
  }
  return result;
}

function explicitIds(text: string): string[] {
  return [...text.matchAll(EXPLICIT_ID)].map((m) => m[1]!);
}

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isFile());
}

function isInside(parent: string, path: string): boolean {
  return path.startsWith(parent + sep);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function checkDocs(rootDir: string): CheckResult {
  const root = resolve(rootDir);
  const errors: string[] = [];
  const rel = (path: string) => relative(root, path);

  for (const name of REQUIRED) {
    const path = join(root, name);
    if (!existsSync(path) || !statSync(path).isFile())
      errors.push("Missing required core file: " + name);
  }

  const rawRoot = join(root, "docs/sources/raw");
  const candidates = [
    ...readdirSync(root)
      .filter((name) => name.endsWith(".md"))
      .map((name) => join(root, name)),
    ...filesUnder(join(root, "docs")).filter((path) => path.endsWith(".md")),
  ].filter((path) => statSync(path).isFile());
  const docs = new Map<string, string>();
  for (const path of [...new Set(candidates)].sort()) {
    if (
      rel(path)
        .split(sep)
        .some((part) => part.startsWith(".")) ||
      isInside(rawRoot, path)
    )
      continue;
    docs.set(path, visibleMarkdown(readFileSync(path, "utf8")));
  }
  const cache = new Map<string, Set<string>>();
  for (const [path, text] of docs) cache.set(path, anchors(text));

  // Returns [null, fragment] for external URLs.
  function localTarget(source: string, target: string): [string | null, string] {
    const hashAt = target.indexOf("#");
    const fragment = hashAt === -1 ? "" : target.slice(hashAt + 1);
    const beforeHash = hashAt === -1 ? target : target.slice(0, hashAt);
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) || target.startsWith("//"))
      return [null, fragment];
    const pathPart = beforeHash.split("?", 1)[0];
    const path = pathPart ? resolve(dirname(source), safeDecode(pathPart)) : source;
    if (path !== root && !isInside(root, path))
      throw new Error("local link leaves repository: " + target);
    return [path, safeDecode(fragment)];
  }

  function verifyLink(source: string, target: string, where: string): void {
    if (target.startsWith("MISSING_REFERENCE:")) {
      errors.push(`${where}: unresolved ${target}`);
      return;
    }
    let path: string | null;
    let fragment: string;
    try {
      [path, fragment] = localTarget(source, target);
    } catch (error) {
      errors.push(`${where}: ${(error as Error).message}`);
      return;
    }
    if (path === null) return;
    if (!existsSync(path)) {
      errors.push(`${where}: missing local target: ${target}`);
    } else if (fragment && extname(path) === ".md") {
      if (!cache.has(path)) cache.set(path, anchors(visibleMarkdown(readFileSync(path, "utf8"))));
      if (!cache.get(path)!.has(fragment)) errors.push(`${where}: missing anchor: ${target}`);
    }
  }

  let linkCount = 0;
  for (const [path, text] of docs) {
    for (const [position, target] of links(text)) {
      linkCount += 1;
      const line = text.slice(0, position).split("\n").length;
      verifyLink(path, target, `${rel(path)}:${line}`);
    }
    const seen = new Map<string, number>();
    for (const id of explicitIds(text)) seen.set(id, (seen.get(id) ?? 0) + 1);
    for (const [id, count] of seen) {
      if (count > 1) errors.push(`${rel(path)}: duplicate explicit anchor: ${id}`);
    }
  }

  let archiveCount = 0;
  const sources = join(root, "docs/sources");
  if (existsSync(sources)) {
    try {
      const manifest = JSON.parse(readFileSync(join(sources, "manifest.json"), "utf8"));
      const registry = manifest.files_sha256;
      if (typeof registry !== "object" || registry === null || Array.isArray(registry)) {
        throw new Error("files_sha256 must be an object");
      }
      const registered = new Set<string>();
      for (const [name, expected] of Object.entries(registry)) {
        const path = resolve(sources, name);
        if (!isInside(rawRoot, path))
          throw new Error("Archive entry must stay under docs/sources/raw: " + name);
        if (typeof expected !== "string" || !SHA256.test(expected))
          throw new Error("Invalid SHA-256 for " + name);
        registered.add(path);
        if (createHash("sha256").update(readFileSync(path)).digest("hex") !== expected) {
          errors.push("Archive checksum mismatch: " + name);
        }
        archiveCount += 1;
      }
      for (const path of filesUnder(rawRoot).sort()) {
        if (!registered.has(path)) errors.push("Unregistered archive file: " + rel(path));
      }
    } catch (error) {
      errors.push("Cannot validate source manifest: " + (error as Error).message);
    }
  }

  let activeCount = 0;
  const behaviorIndex = join(root, "docs/behaviors.md");
  if (existsSync(behaviorIndex)) {
    const indexed = new Set<string>();
    for (const row of (docs.get(behaviorIndex) ?? "").split("\n")) {
      const match = /^\| ([A-Z]+-\d{3}) \|/.exec(row);
      if (!match) continue;
      const id = match[1]!;
      if (indexed.has(id)) errors.push("Duplicate behavior ID: " + id);
      indexed.add(id);
      const cells = row
        .trim()
        .replace(/^\|+|\|+$/g, "")
        .split("|")
        .map((cell) => cell.trim());
      const [, status = "", ruleCell = "", scenarioCell = ""] = cells;
      if (cells.length < 5 || !["active", "retired"].includes(status)) {
        errors.push(id + ": expected status active/retired and five columns");
        continue;
      }
      if (status === "retired") {
        if (cells.slice(2).every((value) => ["", "-", "—"].includes(value))) {
          errors.push(id + ": retired ID needs a reason or replacement");
        }
        continue;
      }
      activeCount += 1;
      const expected: Array<[string, string, string]> = [
        [ruleCell, id.toLowerCase(), "rule"],
        [scenarioCell, "scenario-" + id.toLowerCase(), "scenario"],
      ];
      for (const [cell, fragment, label] of expected) {
        const [target, ...others] = links(cell).map(([, linked]) => linked);
        if (target === undefined || others.length > 0) {
          errors.push(`${id}: expected one authoritative ${label} link`);
          continue;
        }
        try {
          const [path, anchor] = localTarget(behaviorIndex, target);
          if (
            path === null ||
            path === behaviorIndex ||
            extname(path) !== ".md" ||
            anchor !== fragment
          ) {
            throw new Error(`invalid ${label} reference`);
          }
          const text = docs.get(path);
          if (
            text === undefined ||
            explicitIds(text).filter((value) => value === fragment).length !== 1
          ) {
            throw new Error(`missing unique ${label} anchor`);
          }
        } catch (error) {
          errors.push(`${id}: ${(error as Error).message}`);
        }
      }
    }
  }

  const summary =
    `PASS: ${docs.size} Markdown files, ${linkCount} links, ` +
    `${activeCount} active behavior rules, ${archiveCount} registered archive files.`;
  return { errors, summary };
}

function main(): number {
  const flag = process.argv.indexOf("--root");
  const root = flag === -1 ? fileURLToPath(new URL("..", import.meta.url)) : process.argv[flag + 1];
  if (root === undefined) {
    console.error("Usage: --root <directory>");
    return 2;
  }
  const { errors, summary } = checkDocs(root);
  if (errors.length) {
    console.error("Documentation checks failed:");
    for (const error of errors) console.error("- " + error);
    return 1;
  }
  console.log(summary);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main());
}
