import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from "./model";

// A listing's photo (RULE-006): uploaded by the browser straight to Convex's
// storage, then attached to the listing, which checks it here.

/**
 * A photo must be a JPEG, PNG or WebP image (PHOTO_TYPES) of 5 MB at most, and belong
 * to no other listing: its address shows its ID, so without this check one
 * listing could take another's photo.
 */
export async function checkPhoto(
  ctx: QueryCtx,
  photoId: Id<"_storage">,
  toolId?: Id<"tools">,
): Promise<void> {
  const file = await ctx.db.system.get("_storage", photoId);
  if (file === null) {
    throw new ConvexError("That photo didn't upload. Try again.");
  }
  if (!file.contentType || !PHOTO_TYPES.includes(file.contentType)) {
    throw new ConvexError("A photo must be a JPEG, PNG or WebP image.");
  }
  if (file.size > PHOTO_MAX_BYTES) {
    throw new ConvexError("Keep the photo to 5 MB or less.");
  }
  const owner = await ctx.db
    .query("tools")
    .withIndex("by_photo", (q) => q.eq("photoId", photoId))
    .first();
  if (owner !== null && owner._id !== toolId) {
    throw new ConvexError("That photo belongs to another listing.");
  }
}

/** The address the browser loads a tool's photo from, or null without one. */
export async function photoUrl(ctx: QueryCtx, tool: Doc<"tools"> | null) {
  return tool?.photoId ? await ctx.storage.getUrl(tool.photoId) : null;
}

/** Deletes a photo's file, which no listing then shows. */
export async function deletePhoto(ctx: MutationCtx, photoId: Id<"_storage"> | undefined) {
  if (photoId !== undefined) {
    await ctx.storage.delete(photoId);
  }
}
