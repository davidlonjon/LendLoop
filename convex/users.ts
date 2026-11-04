import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { recordAudit } from "./lib/audit";
import { findUserByClerkId, requireIdentity } from "./lib/auth";
import { HIDDEN_CHARACTERS } from "./lib/model";
import { views } from "./lib/views";
import { roleValidator } from "./schema";

/**
 * Creates the caller's user record on their first signed-in visit, and keeps
 * their email and first name in step with Clerk afterwards. Everything comes
 * from the session token; the function takes no arguments (RULE-001).
 */
export const ensureCurrent = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    if (!identity.email) {
      throw new ConvexError(
        "The Clerk session token has no email claim. Add it in the Clerk dashboard as the README describes.",
      );
    }
    const email = identity.email.toLowerCase();
    const firstName = cleanFirstName(identity.givenName);

    const existing = await findUserByClerkId(ctx, identity.subject);
    if (existing === null) {
      // Every account starts as a user (RULE-002).
      await ctx.db.insert("users", {
        clerkUserId: identity.subject,
        email,
        firstName,
        role: "user",
        trustedLender: false,
      });
    } else if (existing.email !== email || existing.firstName !== firstName) {
      await ctx.db.patch("users", existing._id, { email, firstName });
    }
    return null;
  },
});

/**
 * The first name from the session token, with each hidden character (see
 * HIDDEN_CHARACTERS) turned into a space, and spaces collapsed. Convex doesn't
 * refuse them, as it does in listings: the name comes from Clerk's profile,
 * not a form of the app, and refusing would lock the user out. Undefined when
 * nothing is left, as for a user without a first name.
 */
function cleanFirstName(givenName: string | undefined): string | undefined {
  const hidden = new RegExp(HIDDEN_CHARACTERS.source, "gu");
  return (givenName ?? "").replace(hidden, " ").replace(/\s+/g, " ").trim() || undefined;
}

/** The caller's own profile, or null until ensureCurrent has created it. */
export const current = query({
  args: {},
  returns: views.currentUser,
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const user = await findUserByClerkId(ctx, identity.subject);
    if (user === null) {
      return null;
    }
    return {
      email: user.email,
      firstName: user.firstName ?? null,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/**
 * Grants or removes the admin role. Internal, so the browser cannot call it
 * (RULE-002). A change is recorded in the audit log, with no actor, since
 * there is no session (RULE-019). An operator runs it from the command line:
 *
 *   npx convex run users:setRole '{"email": "dana@example.com", "role": "admin"}'
 */
export const setRole = internalMutation({
  args: { email: v.string(), role: roleValidator },
  handler: async (ctx, { email, role }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email.toLowerCase()))
      .unique();
    if (user === null) {
      throw new ConvexError(
        `No user with the email ${email}. They must sign in to LendLoop once first.`,
      );
    }
    if (user.role !== role) {
      await ctx.db.patch("users", user._id, { role });
      await recordAudit(ctx, {
        action: role === "admin" ? "made_admin" : "made_user",
        targetUserId: user._id,
      });
    }
    return `${user.email} is now ${role === "admin" ? "an admin" : "a user"}.`;
  },
});
