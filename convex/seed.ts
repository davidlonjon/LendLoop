import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { todayUtc } from "./lib/dates";
import type { Category, Condition } from "./lib/model";

/**
 * Demo data for reviewers: four neighbors, their tools, and requests in every
 * status, including an overdue loan, which the request form can't create
 * because requests can't start in the past. Internal, so only an operator can
 * run it, and only once:
 *
 *   npx convex run seed:run
 *
 * To appear in the demo yourself, sign in once, then pass your email instead:
 *
 *   npx convex run seed:run '{"you": "you@example.com"}'
 *
 * The demo neighbors have no Clerk account, so nobody can sign in as them.
 * Seeding sends no notifications: it writes history, not new events.
 */
export const run = internalMutation({
  args: { you: v.optional(v.string()) },
  handler: async (ctx, { you }) => {
    const seeded = await ctx.db
      .query("users")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", "seed_ana"))
      .unique();
    if (seeded !== null) {
      throw new ConvexError("The demo data is already there.");
    }
    const me =
      you === undefined
        ? null
        : await ctx.db
            .query("users")
            .withIndex("by_email", (q) => q.eq("email", you.toLowerCase()))
            .unique();
    if (you !== undefined && me === null) {
      throw new ConvexError(`No user with the email ${you}. Sign in to LendLoop once first.`);
    }

    const today = todayUtc();
    const day = (offset: number) =>
      new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    const now = Date.now();

    const neighbor = async (key: string, firstName: string, trustedLender = false) =>
      await ctx.db.insert("users", {
        clerkUserId: `seed_${key}`,
        email: `${key}@example.com`,
        firstName,
        role: "user",
        trustedLender,
      });
    const ana = await neighbor("ana", "Ana", true);
    const ben = await neighbor("ben", "Ben");
    const chloe = await neighbor("chloe", "Chloé");
    const dev = await neighbor("dev", "Dev");

    const tool = async (
      ownerId: Id<"users">,
      name: string,
      category: Category,
      condition: Condition,
      description: string,
    ) => await ctx.db.insert("tools", { ownerId, name, category, condition, description });
    const drill = await tool(
      ana,
      "Cordless drill",
      "Power tools",
      "Good",
      "18V, two batteries and a set of bits.",
    );
    const ladder = await tool(
      ana,
      "Ladder",
      "Hand tools",
      "Fair",
      "Aluminium, 3 m, a little wobbly at the top.",
    );
    const trimmer = await tool(
      ana,
      "Hedge trimmer",
      "Garden",
      "Good",
      "Electric, 50 cm blade, 10 m cable.",
    );
    const stove = await tool(
      ben,
      "Camping stove",
      "Camping",
      "Good",
      "Two burners. Gas canister not included.",
    );
    const washer = await tool(
      ben,
      "Pressure washer",
      "Cleaning",
      "New",
      "Great for patios and bikes.",
    );
    const mixer = await tool(chloe, "Stand mixer", "Kitchen", "Good", "With dough hook and whisk.");
    const saw = await tool(
      chloe,
      "Circular saw",
      "Power tools",
      "Worn",
      "Works fine; the blade needs replacing soon.",
    );
    const wheelbarrow = await tool(
      dev,
      "Wheelbarrow",
      "Garden",
      "Fair",
      "Big tub, one slightly soft tyre.",
    );

    const loan = async (
      toolId: Id<"tools">,
      lenderId: Id<"users">,
      borrowerId: Id<"users">,
      start: number,
      end: number,
      status: "pending" | "approved" | "declined" | "cancelled" | "returned",
    ) =>
      await ctx.db.insert("loans", {
        toolId,
        lenderId,
        borrowerId,
        startDate: day(start),
        endDate: day(end),
        status,
        statusChangedAt: now,
      });
    await loan(ladder, ana, ben, -9, -3, "approved"); // overdue since 3 days ago
    await loan(stove, ben, chloe, -2, 2, "approved"); // in progress
    await loan(drill, ana, dev, 5, 7, "approved"); // upcoming
    await loan(mixer, chloe, ben, 3, 4, "pending");
    await loan(washer, ben, dev, -20, -18, "returned");
    await loan(trimmer, ana, chloe, 6, 8, "declined");

    if (me !== null) {
      await loan(wheelbarrow, dev, me._id, -6, -1, "approved"); // your overdue loan
      await loan(saw, chloe, me._id, 4, 5, "pending");
      const hose = await tool(
        me._id,
        "Garden hose",
        "Garden",
        "Good",
        "25 m, with a spray nozzle.",
      );
      await loan(hose, me._id, dev, 2, 3, "pending");
    }
    return me === null
      ? "Added 4 neighbors, 8 tools and 6 requests."
      : `Added 4 neighbors, 9 tools and 9 requests, 3 of them involving ${me.email}.`;
  },
});
