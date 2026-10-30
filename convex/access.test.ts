import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";

// Checks that cover every function the browser can call, so a new function
// cannot skip them. Each new public function must be added to sampleArgs, with
// arguments that are valid apart from the missing session.
const sampleArgs: Record<string, Record<string, unknown>> = {
  "users:current": {},
  "users:ensureCurrent": {},
};

// Public functions that signed-out visitors may call (RULE-005).
const openToVisitors = new Set<string>();

type RegisteredFunction = {
  isPublic?: boolean;
  isQuery?: boolean;
  isMutation?: boolean;
  isAction?: boolean;
  exportArgs(): string;
};

async function publicFunctions() {
  const found: { name: string; fn: RegisteredFunction }[] = [];
  for (const [path, load] of Object.entries(modules)) {
    const moduleName = path.replace(/^\.\//, "").replace(/\.[cm]?[jt]s$/, "");
    const exported = (await load()) as Record<string, unknown>;
    for (const [exportName, value] of Object.entries(exported)) {
      // Registered Convex functions are functions carrying isPublic and friends.
      const fn = (typeof value === "function" ? value : {}) as Partial<RegisteredFunction>;
      if (fn.isPublic) {
        found.push({ name: `${moduleName}:${exportName}`, fn: fn as RegisteredFunction });
      }
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

// Field names of every object in a Convex argument validator, at any depth.
function fieldNames(validator: unknown): string[] {
  if (Array.isArray(validator)) {
    return validator.flatMap(fieldNames);
  }
  if (typeof validator !== "object" || validator === null) {
    return [];
  }
  const node = validator as Record<string, unknown>;
  const own =
    node.type === "object" && typeof node.value === "object" && node.value !== null
      ? Object.keys(node.value)
      : [];
  return [...own, ...Object.values(node).flatMap(fieldNames)];
}

describe("RULE-001: identity comes from the session", () => {
  test("every public function is listed in this test", async () => {
    const names = (await publicFunctions()).map((f) => f.name);
    expect(names).toEqual(Object.keys(sampleArgs).sort());
  });

  test("without a session, every public function is refused", async () => {
    const t = convexTest(schema, modules);
    for (const { name, fn } of await publicFunctions()) {
      if (openToVisitors.has(name)) {
        continue;
      }
      const args = sampleArgs[name];
      const call = fn.isQuery
        ? t.query(makeFunctionReference<"query">(name), args)
        : fn.isMutation
          ? t.mutation(makeFunctionReference<"mutation">(name), args)
          : t.action(makeFunctionReference<"action">(name), args);
      await expect(call, name).rejects.toThrow("Sign in to continue.");
    }
  });
});

describe("RULE-002: two roles, granted outside the app", () => {
  test("no public function accepts a role", async () => {
    for (const { name, fn } of await publicFunctions()) {
      const fields = fieldNames(JSON.parse(fn.exportArgs()));
      expect(fields, name).not.toContain("role");
    }
  });
});
