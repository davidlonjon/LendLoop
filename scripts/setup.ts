// Connects the local services, run while `npm run dev` runs in another terminal
// (Convex stores variables only while its local backend is up). It gives Convex
// the Clerk issuer and n8n's webhook, creates the two secrets that sign requests
// between Convex and n8n, writes them to .env for Docker Compose, and starts n8n
// and Mailpit. A rerun keeps the secrets Convex already has.
// Runs with Node 22.18+ (built-in TypeScript support), no dependencies.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SECRETS = ["CONVEX_TO_N8N_SECRET", "N8N_TO_CONVEX_SECRET"];
const N8N_WEBHOOK_URL = "http://localhost:5678/webhook/lendloop-notification";

// KEY=value, KEY="value", KEY='value', each optionally after "export ".
const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(?:"(.*)"|'(.*)'|(.*?))\s*$/;

/** The KEY=value lines of a .env file. */
export function parseEnv(text: string): Map<string, string> {
  const env = new Map<string, string>();
  for (const line of text.split("\n")) {
    const match = ENV_LINE.exec(line);
    if (match?.[1]) env.set(match[1], match[2] ?? match[3] ?? match[4] ?? "");
  }
  return env;
}

/**
 * Clerk's Frontend API URL, which the publishable key carries: after pk_test_
 * or pk_live_, the URL's host and a "$", in base64.
 */
export function frontendApiUrl(publishableKey: string): string {
  const encoded = /^pk_(?:test|live)_(.+)$/.exec(publishableKey)?.[1] ?? "";
  const host = Buffer.from(encoded, "base64").toString("utf8");
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+\$$/i.test(host)) {
    throw new Error(
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY in .env.local isn't a Clerk publishable key. Paste the Quick copy lines from Clerk's API keys page.",
    );
  }
  return `https://${host.slice(0, -1)}`;
}

/** Convex's variables: the Clerk issuer, n8n's webhook, and the two secrets, kept if Convex has them. */
export function convexVariables(publishableKey: string, existing: Map<string, string>) {
  return new Map([
    ["CLERK_FRONTEND_API_URL", frontendApiUrl(publishableKey)],
    ["N8N_WEBHOOK_URL", N8N_WEBHOOK_URL],
    ...SECRETS.map((name): [string, string] => [
      name,
      existing.get(name) || randomBytes(32).toString("hex"),
    ]),
  ]);
}

/** The .env file with the two secrets from `variables`, keeping its other lines. */
export function withSecrets(dotenv: string, variables: Map<string, string>): string {
  const others = dotenv
    .split("\n")
    .filter((line) => line.trim() && !SECRETS.includes(ENV_LINE.exec(line)?.[1] ?? ""));
  const secrets = SECRETS.map((name) => `${name}=${variables.get(name) ?? ""}`);
  return [...others, ...secrets].join("\n") + "\n";
}

function main(): number {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const read = (file: string) =>
    existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : "";
  const local = parseEnv(read(".env.local"));
  const publishableKey = local.get("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  if (!publishableKey || !local.get("CLERK_SECRET_KEY")) {
    console.error("Put the two Clerk keys in .env.local first (README, Setup step 2).");
    return 1;
  }
  if (!local.get("CONVEX_DEPLOYMENT")) {
    console.error(
      "Start `npm run dev` in another terminal first: it creates the local Convex deployment.",
    );
    return 1;
  }
  // Convex's output stays in this process: `env list` prints the secrets.
  const convex = (args: string[], input?: string) =>
    execFileSync("npx", ["convex", ...args], { cwd: root, input, encoding: "utf8", stdio: "pipe" });
  try {
    const variables = convexVariables(
      publishableKey,
      parseEnv(convex(["env", "list", "--include-values"])),
    );
    convex(["env", "set", "--force"], [...variables].map(([k, v]) => `${k}=${v}\n`).join(""));
    console.log(`Convex has its ${variables.size} variables.`);
    writeFileSync(join(root, ".env"), withSecrets(read(".env"), variables));
    chmodSync(join(root, ".env"), 0o600);
    console.log(".env has the two secrets for Docker Compose. Starting n8n and Mailpit:");
    execFileSync("docker", ["compose", "up", "-d"], { cwd: root, stdio: "inherit" });
  } catch (error) {
    const { stderr, message } = error as { stderr?: string; message: string };
    // Convex's own messages, such as "Local backend isn't running", without Node's warnings.
    const lines = (stderr || message).split("\n").filter((l) => l.trim() && !/Warning/.test(l));
    console.error(lines.join("\n"));
    return 1;
  }
  console.log(`
Done. Convex pushes again on its own and then starts the app: http://localhost:3000
Emails land in Mailpit: http://localhost:8025
The n8n editor is at http://localhost:5678, after about a minute on its first start.`);
  return 0;
}

if (import.meta.main) {
  process.exit(main());
}
