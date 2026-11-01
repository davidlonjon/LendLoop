// Read-only checks for the n8n workflow JSON in n8n/workflows: no secrets, no
// pinned data, credentials referenced by ID and name only, every signing node
// using a credential, the error workflow linked, and no data kept from
// successful runs. Also checks that no value from .env appears in a workflow.
// Runs with Node 22.18+ (built-in TypeScript support), no dependencies.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The credentials n8n/start.sh creates. Workflows may reference only these. */
export const KNOWN_CREDENTIALS: Record<string, string> = {
  llConvexToN8nKey: "crypto",
  llN8nToConvexKey: "crypto",
  llMailpitSmtp001: "smtp",
};
const ERROR_WORKFLOW_ID = "llErrorHandler01";

// Strings that look like secrets: long hex or base64 runs, API keys, PEM blocks.
const SECRET_PATTERNS = [
  /\b[0-9a-f]{32,}\b/i,
  /\b[A-Za-z0-9+/]{40,}={0,2}/,
  /\b(sk|pk)_(test|live)_[A-Za-z0-9]+/,
  /-----BEGIN [A-Z ]+-----/,
];

type Node = {
  name: string;
  type: string;
  parameters?: Record<string, unknown>;
  credentials?: Record<string, { id?: string; name?: string; [key: string]: unknown }>;
};
type Workflow = {
  id?: string;
  name?: string;
  nodes?: Node[];
  pinData?: Record<string, unknown>;
  settings?: Record<string, unknown>;
};

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

// KEY=value, KEY="value", KEY='value', each optionally after "export ".
const ENV_LINE = /^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=\s*(?:"(.*)"|'(.*)'|(.*?))\s*$/;

/** Values of the KEY=value lines in a .env file, long enough to be secrets. */
export function envValues(path: string): string[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => ENV_LINE.exec(line))
    .map((match) => (match ? (match[1] ?? match[2] ?? match[3] ?? "") : ""))
    .filter((value) => value.length >= 12);
}

export function checkWorkflow(file: string, workflow: Workflow, secrets: string[] = []): string[] {
  const errors: string[] = [];
  const where = (detail: string) => `${file}: ${detail}`;
  if (!workflow.id || !workflow.name || !Array.isArray(workflow.nodes)) {
    return [where("expected an id, a name and a list of nodes")];
  }
  if (workflow.pinData && Object.keys(workflow.pinData).length > 0) {
    errors.push(where("contains pinned data"));
  }
  if (workflow.settings?.saveDataSuccessExecution !== "none") {
    errors.push(where('settings.saveDataSuccessExecution must be "none" (RULE-015)'));
  }
  const isErrorHandler = workflow.nodes.some((n) => n.type === "n8n-nodes-base.errorTrigger");
  if (!isErrorHandler && workflow.settings?.errorWorkflow !== ERROR_WORKFLOW_ID) {
    errors.push(where(`settings.errorWorkflow must be ${ERROR_WORKFLOW_ID} (RULE-018)`));
  }

  for (const node of workflow.nodes) {
    for (const [type, reference] of Object.entries(node.credentials ?? {})) {
      const extra = Object.keys(reference).filter((key) => key !== "id" && key !== "name");
      if (extra.length > 0) {
        errors.push(where(`node "${node.name}" holds credential data (${extra.join(", ")})`));
      }
      if (!reference.id || KNOWN_CREDENTIALS[reference.id] !== type) {
        errors.push(where(`node "${node.name}" uses an unknown ${type} credential`));
      }
    }
    if (
      node.type === "n8n-nodes-base.crypto" &&
      node.parameters?.action === "hmac" &&
      !node.credentials?.crypto
    ) {
      errors.push(where(`node "${node.name}" signs without a credential`));
    }
    for (const value of strings(node.parameters)) {
      if (SECRET_PATTERNS.some((pattern) => pattern.test(value))) {
        errors.push(where(`node "${node.name}" has a value that looks like a secret`));
        break;
      }
    }
  }

  const text = JSON.stringify(workflow);
  for (const secret of secrets) {
    if (text.includes(secret)) errors.push(where("contains a value from .env"));
  }
  return errors;
}

export function checkWorkflows(root: string) {
  const dir = join(root, "n8n/workflows");
  const files = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
    : [];
  const secrets = envValues(join(root, ".env"));
  const errors: string[] = files.length ? [] : ["No workflow JSON found in n8n/workflows"];
  const ids = new Set<string>();
  for (const file of files) {
    let workflow: Workflow;
    try {
      workflow = JSON.parse(readFileSync(join(dir, file), "utf8"));
    } catch (error) {
      errors.push(`${file}: not valid JSON (${(error as Error).message})`);
      continue;
    }
    if (workflow.id) ids.add(workflow.id);
    errors.push(...checkWorkflow(file, workflow, secrets));
  }
  if (files.length && !ids.has(ERROR_WORKFLOW_ID)) {
    errors.push(`The error workflow ${ERROR_WORKFLOW_ID} is missing`);
  }
  return {
    errors,
    summary: `PASS: ${files.length} workflows, ${secrets.length} .env values checked.`,
  };
}

function main(): number {
  const flag = process.argv.indexOf("--root");
  const root = flag === -1 ? fileURLToPath(new URL("..", import.meta.url)) : process.argv[flag + 1];
  if (root === undefined) {
    console.error("Usage: --root <directory>");
    return 2;
  }
  const { errors, summary } = checkWorkflows(root);
  if (errors.length) {
    console.error("Workflow checks failed:");
    for (const error of errors) console.error("- " + error);
    return 1;
  }
  console.log(summary);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main());
}
