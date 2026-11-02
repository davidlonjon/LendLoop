import { convexTest, type TestConvex } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { modules } from "./test.setup";

const listing = {
  name: "Drill",
  category: "Power tools",
  condition: "Good",
  description: "Cordless.",
} as const;

// Pagination options for the lists, which read one page at a time.
const page = { paginationOpts: { numItems: 10, cursor: null } };

// Checks that cover every function the browser can call, so a new function
// cannot skip them. Each new public function must be added to sampleArgs, with
// arguments that are valid apart from the missing session.
async function sampleArgs(
  t: TestConvex<typeof schema>,
): Promise<Record<string, Record<string, unknown>>> {
  const { userId, toolId, loanId, outboxId, photoId } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      clerkUserId: "user_alice",
      email: "alice@example.com",
      role: "user",
      trustedLender: false,
    });
    const toolId = await ctx.db.insert("tools", { ownerId: userId, ...listing });
    const loanId = await ctx.db.insert("loans", {
      toolId,
      borrowerId: userId,
      lenderId: userId,
      startDate: "2099-01-01",
      endDate: "2099-01-02",
      status: "pending",
      statusChangedAt: 0,
    });
    const outboxId = await ctx.db.insert("outbox", {
      loanId,
      type: "request_created",
      payload: {
        recipientEmail: "alice@example.com",
        toolName: "Drill",
        startDate: "2099-01-01",
        endDate: "2099-01-02",
        status: "pending",
      },
      status: "failed",
      attempts: 5,
    });
    const photoId = await ctx.storage.store(new Blob(["photo"], { type: "image/png" }));
    return { userId, toolId, loanId, outboxId, photoId };
  });
  return {
    "admin:listAuditLog": { ...page },
    "admin:listFailedAutomations": {},
    "admin:listLenders": { ...page },
    "admin:listLoans": { ...page, status: "approved" },
    "admin:retryDelivery": { outboxId },
    "admin:setTrustedLender": { userId, trusted: true },
    "admin:summary": {},
    "loans:approve": { loanId },
    "loans:cancel": { loanId },
    "loans:counts": {},
    "loans:decline": { loanId },
    "loans:listIncoming": { ...page },
    "loans:listMine": { ...page },
    "loans:markReturned": { loanId },
    "loans:request": { toolId, startDate: "2099-02-01", endDate: "2099-02-02" },
    "photos:discardUpload": { photoId },
    "photos:upload": { bytes: new ArrayBuffer(8) },
    "tools:create": listing,
    "tools:get": { toolId },
    "tools:listAll": { ...page },
    "tools:listMine": { ...page },
    "tools:listPublic": { ...page },
    "tools:remove": { toolId },
    "tools:update": { toolId, ...listing },
    "users:current": {},
    "users:ensureCurrent": {},
  };
}

// Public functions that signed-out visitors may call (RULE-005).
const openToVisitors = new Set(["tools:listPublic"]);

type RegisteredFunction = {
  isPublic?: boolean;
  isQuery?: boolean;
  isMutation?: boolean;
  isAction?: boolean;
  exportArgs(): string;
  exportReturns(): string | null;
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
    const listed = Object.keys(await sampleArgs(convexTest(schema, modules)));
    expect(names).toEqual(listed.sort());
  });

  test("without a session, every public function is refused", async () => {
    const t = convexTest(schema, modules);
    const samples = await sampleArgs(t);
    for (const { name, fn } of await publicFunctions()) {
      if (openToVisitors.has(name)) {
        continue;
      }
      const args = samples[name];
      const call = fn.isQuery
        ? t.query(makeFunctionReference<"query">(name), args)
        : fn.isMutation
          ? t.mutation(makeFunctionReference<"mutation">(name), args)
          : t.action(makeFunctionReference<"action">(name), args);
      await expect(call, name).rejects.toThrow("Sign in to continue.");
    }
  });
});

describe("RULE-005 and RULE-015: share only what the receiver needs", () => {
  test("every public function declares what it returns, so an extra field fails", async () => {
    for (const { name, fn } of await publicFunctions()) {
      expect(fn.exportReturns(), name).not.toBeNull();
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

describe("RULE-019: admin actions are recorded", () => {
  test("no public function takes an audit log entry, so none can edit or delete one", async () => {
    const tablesTaken = (fn: RegisteredFunction) =>
      [...JSON.stringify(JSON.parse(fn.exportArgs())).matchAll(/"tableName":"(\w+)"/g)].map(
        (match) => match[1],
      );
    const functions = await publicFunctions();
    // The check can see ID arguments: tools.remove takes a tool.
    expect(tablesTaken(functions.find((f) => f.name === "tools:remove")!.fn)).toContain("tools");
    for (const { name, fn } of functions) {
      expect(tablesTaken(fn), name).not.toContain("auditLog");
    }
  });
});
