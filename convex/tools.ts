import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { recordAudit } from "./lib/audit";
import { requireUser } from "./lib/auth";
import { isLentOut, isOverdue, todayUtc } from "./lib/dates";
import { approvedLoans, notify, setStatus } from "./lib/loans";
import {
  type Category,
  categoryValidator,
  type Condition,
  conditionValidator,
  DESCRIPTION_MAX_LENGTH,
  MAX_ACTIVE_LISTINGS,
  NAME_MAX_LENGTH,
} from "./lib/model";

const listingFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

/** RULE-006. The validators above already limit the category and condition. */
function checkListing(fields: {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
}) {
  const name = fields.name.trim();
  const description = fields.description.trim();
  if (name.length === 0) {
    throw new ConvexError("Give the tool a name.");
  }
  if (name.length > NAME_MAX_LENGTH) {
    throw new ConvexError(`Keep the name to ${NAME_MAX_LENGTH} characters or fewer.`);
  }
  if (description.length === 0) {
    throw new ConvexError("Add a short description.");
  }
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new ConvexError(`Keep the description to ${DESCRIPTION_MAX_LENGTH} characters or fewer.`);
  }
  return { name, category: fields.category, condition: fields.condition, description };
}

async function getActiveTool(ctx: QueryCtx, toolId: Id<"tools">): Promise<Doc<"tools">> {
  const tool = await ctx.db.get("tools", toolId);
  if (tool === null || tool.removedAt !== undefined) {
    throw new ConvexError("This listing no longer exists.");
  }
  return tool;
}

async function activeTools(ctx: QueryCtx, category?: Category) {
  return await ctx.db
    .query("tools")
    .withIndex("by_removed_and_category", (q) =>
      category === undefined
        ? q.eq("removedAt", undefined)
        : q.eq("removedAt", undefined).eq("category", category),
    )
    .collect();
}

/**
 * Whether the tool is free today, whether it is overdue, and the approved
 * loans a new request must not overlap (RULE-009). Dates only: nothing about
 * the borrowers. An overdue loan blocks every request until it is returned,
 * so its past dates are left out of the booked ranges.
 */
async function availability(ctx: QueryCtx, toolId: Id<"tools">, today: string) {
  const loans = await approvedLoans(ctx, toolId);
  const booked = loans
    .filter((loan) => loan.endDate >= today)
    .map(({ startDate, endDate }) => ({ startDate, endDate }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return {
    availableToday: !loans.some((loan) => isLentOut(loan, today)),
    overdue: loans.some((loan) => isOverdue(loan, today)),
    booked,
  };
}

/** A new listing, within the limit per user (RULE-006, RULE-020). */
export const create = mutation({
  args: listingFields,
  handler: async (ctx, fields) => {
    const me = await requireUser(ctx);
    const active = await ctx.db
      .query("tools")
      .withIndex("by_owner_and_removed", (q) => q.eq("ownerId", me._id).eq("removedAt", undefined))
      .take(MAX_ACTIVE_LISTINGS);
    if (active.length >= MAX_ACTIVE_LISTINGS) {
      throw new ConvexError(
        `You have ${MAX_ACTIVE_LISTINGS} listings, the most allowed. Remove a listing to add another.`,
      );
    }
    return await ctx.db.insert("tools", { ownerId: me._id, ...checkListing(fields) });
  },
});

/** Only the owner edits a listing; admins can't (RULE-003, RULE-004). */
export const update = mutation({
  args: { toolId: v.id("tools"), ...listingFields },
  handler: async (ctx, { toolId, ...fields }) => {
    const me = await requireUser(ctx);
    const tool = await getActiveTool(ctx, toolId);
    if (tool.ownerId !== me._id) {
      throw new ConvexError("You can only edit your own listings.");
    }
    await ctx.db.patch("tools", toolId, checkListing(fields));
    return null;
  },
});

/**
 * The owner or an admin removes a listing (RULE-003, RULE-004). It is hidden,
 * not deleted. Its pending requests and its approved loans that haven't
 * started are cancelled and their borrowers notified; a loan in progress
 * stays (RULE-007). An admin removing someone else's listing is recorded in
 * the audit log (RULE-019).
 */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await getActiveTool(ctx, toolId);
    if (tool.ownerId !== me._id && me.role !== "admin") {
      throw new ConvexError("You can only remove your own listings.");
    }
    await ctx.db.patch("tools", toolId, { removedAt: Date.now() });
    if (tool.ownerId !== me._id) {
      await recordAudit(ctx, {
        actorId: me._id,
        action: "listing_removed",
        targetUserId: tool.ownerId,
        toolId,
      });
    }

    const today = todayUtc();
    const open = [];
    for (const status of ["approved", "pending"] as const) {
      open.push(
        ...(await ctx.db
          .query("loans")
          .withIndex("by_tool_and_status", (q) => q.eq("toolId", toolId).eq("status", status))
          .collect()),
      );
    }
    for (const loan of open) {
      if (loan.status === "pending" || loan.startDate > today) {
        await setStatus(ctx, loan, "cancelled");
        await notify(ctx, loan._id, "request_cancelled_listing_removed");
      }
    }
    return null;
  },
});

/**
 * The public list: active tools that are not lent out today, with only their
 * name and category (RULE-005). The only function open to signed-out callers.
 */
// eslint-disable-next-line @convex-dev/require-access-control -- Open to signed-out visitors by design (RULE-005).
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const today = todayUtc();
    const result: { name: string; category: Category }[] = [];
    for (const tool of await activeTools(ctx)) {
      const { availableToday } = await availability(ctx, tool._id, today);
      if (availableToday) {
        result.push({ name: tool.name, category: tool.category });
      }
    }
    return result.sort(
      (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
    );
  },
});

/** Every active tool with its availability, for signed-in users. */
export const listAll = query({
  args: { category: v.optional(categoryValidator) },
  handler: async (ctx, { category }) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const tools = await activeTools(ctx, category);
    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get("users", tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          isMine: tool.ownerId === me._id,
          ownerFirstName: owner?.firstName ?? null,
          ownerTrustedLender: owner?.trustedLender ?? false,
          ...(await availability(ctx, tool._id, today)),
        };
      }),
    );
  },
});

/** The caller's own active listings, with their availability. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner_and_removed", (q) => q.eq("ownerId", me._id).eq("removedAt", undefined))
      .collect();
    return await Promise.all(
      tools.map(async (tool) => ({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        ...(await availability(ctx, tool._id, today)),
      })),
    );
  },
});
