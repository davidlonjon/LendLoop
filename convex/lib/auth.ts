import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { Auth } from "convex/server";
import type { QueryCtx } from "../_generated/server";

// The caller is always identified from the Clerk session in ctx.auth, never
// from an argument (RULE-001). Every public function except the public tool
// list starts with requireUser or requireAdmin, or with requireIdentity when
// the session is all it needs: the caller's own profile, and photo uploads.

export async function findUserByClerkId(
  ctx: QueryCtx,
  clerkUserId: string,
): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerkUserId", clerkUserId))
    .unique();
}

/** In queries, mutations and actions alike. */
export async function requireIdentity(ctx: { auth: Auth }) {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw new ConvexError("Sign in to continue.");
  }
  return identity;
}

export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await findUserByClerkId(ctx, identity.subject);
  if (user === null) {
    // The record is created by users.ensureCurrent on the first visit.
    throw new ConvexError("Your account is not set up yet. Reload the page.");
  }
  return user;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("Only admins can do this.");
  }
  return user;
}
