import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const roleValidator = v.union(v.literal("user"), v.literal("admin"));

export default defineSchema({
  // One record per Clerk account, created on the account's first signed-in
  // visit (decision 0003). The role and the Trusted Lender mark live here, not
  // in Clerk, so every check reads them in the same transaction as its data.
  users: defineTable({
    clerkUserId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    role: roleValidator,
    trustedLender: v.boolean(),
  })
    .index("by_clerk_user_id", ["clerkUserId"])
    .index("by_email", ["email"]),
});
