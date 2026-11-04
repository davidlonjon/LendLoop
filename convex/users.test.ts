import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { requireAdmin, requireUser } from "./lib/auth";
import schema from "./schema";
import { modules } from "./test.setup";

const issuer = "https://clerk.example.test";
const alice = { issuer, subject: "user_alice", email: "Alice@Example.com", givenName: "Alice" };
const bob = { issuer, subject: "user_bob", email: "bob@example.com", givenName: "Bob" };

function setup() {
  return convexTest(schema, modules);
}

async function allUsers(t: ReturnType<typeof setup>) {
  return await t.run((ctx) => ctx.db.query("users").collect());
}

describe("RULE-001: identity comes from the session", () => {
  test("ensureCurrent creates the caller's record from the session token", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});

    const users = await allUsers(t);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      clerkUserId: "user_alice",
      email: "alice@example.com",
      firstName: "Alice",
    });
  });

  test("ensureCurrent accepts no identity in its arguments", async () => {
    const t = setup();
    await expect(
      t.withIdentity(bob).mutation(api.users.ensureCurrent, {
        clerkUserId: "user_alice",
        email: "alice@example.com",
      } as never),
    ).rejects.toThrow();
    expect(await allUsers(t)).toHaveLength(0);
  });

  test("ensureCurrent keeps one record and refreshes email and first name", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});
    await t
      .withIdentity({ ...alice, email: "alice.new@example.com", givenName: "Ali" })
      .mutation(api.users.ensureCurrent, {});

    const users = await allUsers(t);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: "alice.new@example.com", firstName: "Ali" });
  });

  test("a first name loses its control and direction characters, each turned into a space", async () => {
    const t = setup();
    // A line break, a tab, and U+202E, which shows what follows it reversed.
    await t
      .withIdentity({ ...alice, givenName: " Ann\nMarie\t\u202Eeoj " })
      .mutation(api.users.ensureCurrent, {});
    expect((await allUsers(t))[0]?.firstName).toBe("Ann Marie eoj");

    // Nothing left: no first name, as for a user without one.
    await t
      .withIdentity({ ...bob, givenName: "\u0007\u2066" })
      .mutation(api.users.ensureCurrent, {});
    expect((await allUsers(t))[1]?.firstName).toBeUndefined();

    // A name stored before the check is cleaned on the next visit; accents,
    // other scripts and emoji stay.
    await t.run(async (ctx) => {
      const user = (await ctx.db.query("users").collect())[0]!;
      await ctx.db.patch("users", user._id, { firstName: "Zoë\u202E" });
    });
    await t
      .withIdentity({ ...alice, givenName: "Zoë\u202E" })
      .mutation(api.users.ensureCurrent, {});
    expect((await allUsers(t))[0]?.firstName).toBe("Zoë");
    await t
      .withIdentity({ ...alice, givenName: "ゾーイ 👩‍🔧" })
      .mutation(api.users.ensureCurrent, {});
    expect((await allUsers(t))[0]?.firstName).toBe("ゾーイ 👩‍🔧");
  });

  test("a session token without an email claim is refused", async () => {
    const t = setup();
    await expect(
      t.withIdentity({ issuer, subject: "user_carol" }).mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow(/no email claim/);
    expect(await allUsers(t)).toHaveLength(0);
  });

  test("current returns the caller's own profile and nobody else's", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});
    await t.withIdentity(bob).mutation(api.users.ensureCurrent, {});

    expect(await t.withIdentity(bob).query(api.users.current, {})).toEqual({
      email: "bob@example.com",
      firstName: "Bob",
      role: "user",
      trustedLender: false,
    });
  });

  test("current is null for a signed-in caller whose record does not exist yet", async () => {
    const t = setup();
    expect(await t.withIdentity(alice).query(api.users.current, {})).toBeNull();
  });

  test("requireUser refuses a caller with no session, or with no record yet", async () => {
    const t = setup();
    await expect(t.run((ctx) => requireUser(ctx))).rejects.toThrow("Sign in to continue.");
    await expect(t.withIdentity(alice).run((ctx) => requireUser(ctx))).rejects.toThrow(
      /not set up yet/,
    );
  });
});

describe("RULE-002: two roles, granted outside the app", () => {
  test("every new account is a user and not a Trusted Lender", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});
    expect(await t.withIdentity(alice).query(api.users.current, {})).toMatchObject({
      role: "user",
      trustedLender: false,
    });
  });

  test("signing in again does not change a granted role", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});
    await t.mutation(internal.users.setRole, { email: "alice@example.com", role: "admin" });
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});

    expect(await t.withIdentity(alice).query(api.users.current, {})).toMatchObject({
      role: "admin",
    });
  });

  test("the operator's command grants and removes admin, effective on the next call", async () => {
    const t = setup();
    await t.withIdentity(alice).mutation(api.users.ensureCurrent, {});
    const asAlice = t.withIdentity(alice);

    await expect(asAlice.run((ctx) => requireAdmin(ctx))).rejects.toThrow(
      "Only admins can do this.",
    );

    // Emails match whatever their case.
    await t.mutation(internal.users.setRole, { email: "ALICE@example.com", role: "admin" });
    expect((await asAlice.run((ctx) => requireAdmin(ctx))).email).toBe("alice@example.com");

    await t.mutation(internal.users.setRole, { email: "alice@example.com", role: "user" });
    await expect(asAlice.run((ctx) => requireAdmin(ctx))).rejects.toThrow(
      "Only admins can do this.",
    );
  });

  test("granting a role to someone who never signed in fails", async () => {
    const t = setup();
    await expect(
      t.mutation(internal.users.setRole, { email: "dana@example.com", role: "admin" }),
    ).rejects.toThrow(/must sign in to LendLoop once first/);
  });

  test("setRole cannot be called from the browser", async () => {
    const { setRole } = (await import("./users")) as unknown as {
      setRole: { isInternal?: boolean; isPublic?: boolean };
    };
    expect(setRole.isInternal).toBe(true);
    expect(setRole.isPublic).toBeUndefined();
  });
});
