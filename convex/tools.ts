import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { recordAudit } from "./lib/audit";
import { requireUser } from "./lib/auth";
import { isLentOut, isOverdue, todayUtc } from "./lib/dates";
import { approvedLoans, notify, setStatus } from "./lib/loans";
import { claimPhoto, deletePhoto, photoUrl } from "./lib/photos";
import { views } from "./lib/views";
import {
  boundedPage,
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

// Control characters, such as line breaks, tabs and null, and the characters
// that reverse or isolate the direction of the text after them, which can make
// a name read differently from what it holds, on the page and in emails.
const HIDDEN_CHARACTERS = /[\p{Cc}‪-‮⁦-⁩]/u;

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
  if (HIDDEN_CHARACTERS.test(name)) {
    throw new ConvexError("Use letters, numbers and punctuation only in the name.");
  }
  // A description may keep its line breaks.
  if (HIDDEN_CHARACTERS.test(description.replace(/[\r\n]/g, ""))) {
    throw new ConvexError(
      "Use letters, numbers, punctuation and line breaks only in the description.",
    );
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

/** Active tools, by category, as a query to paginate. */
function activeTools(ctx: QueryCtx, category?: Category, search = "") {
  // A name is 80 characters at most, so a longer search can't match.
  const words = search.trim().slice(0, NAME_MAX_LENGTH);
  if (words !== "") {
    // Convex's full-text search, best matches first.
    return ctx.db.query("tools").withSearchIndex("search_name", (q) => {
      const active = q.search("name", words).eq("removedAt", undefined);
      return category === undefined ? active : active.eq("category", category);
    });
  }
  return ctx.db
    .query("tools")
    .withIndex("by_removed_and_category", (q) =>
      category === undefined
        ? q.eq("removedAt", undefined)
        : q.eq("removedAt", undefined).eq("category", category),
    );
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
  args: { ...listingFields, photoId: v.optional(v.id("_storage")) },
  returns: v.id("tools"),
  handler: async (ctx, { photoId, ...fields }) => {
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
    if (photoId !== undefined) {
      await claimPhoto(ctx, me._id, photoId);
    }
    return await ctx.db.insert("tools", { ownerId: me._id, ...checkListing(fields), photoId });
  },
});

/**
 * Only the owner edits a listing; admins can't (RULE-003, RULE-004). Without
 * photoId the photo stays; null removes it; a new one replaces it. A photo
 * that goes is deleted (RULE-006).
 */
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    ...listingFields,
    photoId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, { toolId, photoId, ...fields }) => {
    const me = await requireUser(ctx);
    const tool = await getActiveTool(ctx, toolId);
    if (tool.ownerId !== me._id) {
      throw new ConvexError("You can only edit your own listings.");
    }
    if (photoId && photoId !== tool.photoId) {
      await claimPhoto(ctx, me._id, photoId);
    }
    if (photoId !== undefined && photoId !== tool.photoId) {
      await deletePhoto(ctx, tool.photoId);
    }
    await ctx.db.patch("tools", toolId, {
      ...checkListing(fields),
      ...(photoId !== undefined && { photoId: photoId ?? undefined }),
    });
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
  returns: v.null(),
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const tool = await getActiveTool(ctx, toolId);
    if (tool.ownerId !== me._id && me.role !== "admin") {
      throw new ConvexError("You can only remove your own listings.");
    }
    // The row stays for its history; its photo goes (RULE-006, RULE-007).
    await ctx.db.patch("tools", toolId, { removedAt: Date.now(), photoId: undefined });
    await deletePhoto(ctx, tool.photoId);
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
 * name and category (RULE-005), one page at a time, by category. A page can
 * hold fewer tools than asked for, since lent-out ones are left out after
 * reading. The only function open to signed-out callers.
 */
// eslint-disable-next-line @convex-dev/require-access-control -- Open to signed-out visitors by design (RULE-005).
export const listPublic = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: views.publicTools,
  handler: async (ctx, { paginationOpts }) => {
    const today = todayUtc();
    const result = await activeTools(ctx).paginate(boundedPage(paginationOpts));
    const page: { name: string; category: Category; photoUrl: string | null }[] = [];
    for (const tool of result.page) {
      const { availableToday } = await availability(ctx, tool._id, today);
      if (availableToday) {
        page.push({
          name: tool.name,
          category: tool.category,
          photoUrl: await photoUrl(ctx, tool),
        });
      }
    }
    return { ...result, page };
  },
});

/**
 * Every active tool with its availability, for signed-in users, one page at a
 * time: in a category, matching a search on the name, or only those available
 * today. Tools that aren't available are left out after reading, so a page can
 * hold fewer tools than asked for.
 */
export const listAll = query({
  args: {
    category: v.optional(categoryValidator),
    search: v.optional(v.string()),
    availableToday: v.optional(v.boolean()),
    paginationOpts: paginationOptsValidator,
  },
  returns: views.tools,
  handler: async (ctx, { category, search, availableToday, paginationOpts }) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const result = await activeTools(ctx, category, search).paginate(boundedPage(paginationOpts));
    const page = await Promise.all(
      result.page.map((tool) => describeTool(ctx, tool, me._id, today)),
    );
    return { ...result, page: availableToday ? page.filter((tool) => tool.availableToday) : page };
  },
});

/**
 * One active tool, for its own page, as All tools shows it. The ID comes from
 * the page's address, so it is checked here: one that names no tool, or a
 * removed tool, gives null.
 */
export const get = query({
  args: { toolId: v.string() },
  returns: v.union(views.tool, v.null()),
  handler: async (ctx, { toolId }) => {
    const me = await requireUser(ctx);
    const id = ctx.db.normalizeId("tools", toolId);
    const tool = id === null ? null : await ctx.db.get("tools", id);
    if (tool === null || tool.removedAt !== undefined) {
      return null;
    }
    return await describeTool(ctx, tool, me._id, todayUtc());
  },
});

/** A tool as signed-in users see it: no borrower and no email (RULE-015). */
async function describeTool(ctx: QueryCtx, tool: Doc<"tools">, me: Id<"users">, today: string) {
  const owner = await ctx.db.get("users", tool.ownerId);
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    photoUrl: await photoUrl(ctx, tool),
    isMine: tool.ownerId === me,
    ownerFirstName: owner?.firstName ?? null,
    ownerTrustedLender: owner?.trustedLender ?? false,
    ...(await availability(ctx, tool._id, today)),
  };
}

/** The caller's own active listings, with their availability, one page at a time. */
export const listMine = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: views.myTools,
  handler: async (ctx, { paginationOpts }) => {
    const me = await requireUser(ctx);
    const today = todayUtc();
    const result = await ctx.db
      .query("tools")
      .withIndex("by_owner_and_removed", (q) => q.eq("ownerId", me._id).eq("removedAt", undefined))
      .paginate(boundedPage(paginationOpts));
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (tool) => ({
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          photoUrl: await photoUrl(ctx, tool),
          ...(await availability(ctx, tool._id, today)),
        })),
      ),
    };
  },
});
