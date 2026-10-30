import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { todayUtc } from "./lib/dates";
import { describeLoan, firstNameOf } from "./lib/loans";

// An admin's three extra powers (RULE-003): remove any listing (tools.remove),
// view all loans, and mark or unmark a lender as Trusted Lender.

/** Everyone who has listed a tool, so an admin can pick a lender to mark. */
export const listLenders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const activeListings = new Map<Id<"users">, number>();
    for (const tool of await ctx.db.query("tools").collect()) {
      const count = activeListings.get(tool.ownerId) ?? 0;
      activeListings.set(tool.ownerId, count + (tool.removedAt === undefined ? 1 : 0));
    }
    const lenders = await Promise.all(
      [...activeListings].map(async ([userId, count]) => {
        const user = await ctx.db.get(userId);
        return user === null
          ? null
          : {
              _id: user._id,
              firstName: user.firstName ?? null,
              // Admins need the email to tell two neighbors with the same first name apart.
              email: user.email,
              trustedLender: user.trustedLender,
              activeListings: count,
            };
      }),
    );
    return lenders.filter((lender) => lender !== null);
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (user === null) {
      throw new ConvexError("This user doesn't exist.");
    }
    await ctx.db.patch(userId, { trustedLender: trusted });
    return null;
  },
});

/** Every loan, current or past: approved and returned requests. */
export const listLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = todayUtc();
    const loans = [
      ...(await ctx.db
        .query("loans")
        .withIndex("by_status", (q) => q.eq("status", "approved"))
        .collect()),
      ...(await ctx.db
        .query("loans")
        .withIndex("by_status", (q) => q.eq("status", "returned"))
        .collect()),
    ].sort((a, b) => b.startDate.localeCompare(a.startDate));
    return await Promise.all(
      loans.map(async (loan) => ({
        ...(await describeLoan(ctx, loan, today)),
        lenderFirstName: await firstNameOf(ctx, loan.lenderId),
        borrowerFirstName: await firstNameOf(ctx, loan.borrowerId),
      })),
    );
  },
});
