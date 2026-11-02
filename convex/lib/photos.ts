import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

// A listing's photo (RULE-006). convex/photos.ts receives the file, checks it
// and records who uploaded it; saving a listing then claims it here.

/**
 * The photo's type, from its first bytes rather than from what the browser
 * says it is: JPEG, PNG or WebP, or null for anything else.
 */
export function photoType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const startsWith = (signature: number[], at = 0) =>
    signature.every((byte, index) => bytes[at + index] === byte);
  if (startsWith([0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  // "RIFF", the file's size, then "WEBP".
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

/**
 * Saving a listing with a photo claims it: only the user who uploaded it can,
 * and only once, so a photo belongs to one listing. Its address shows its ID,
 * so without this anyone could put another listing's photo on theirs.
 */
export async function claimPhoto(ctx: MutationCtx, me: Id<"users">, photoId: Id<"_storage">) {
  const upload = await ctx.db
    .query("uploads")
    .withIndex("by_storage", (q) => q.eq("storageId", photoId))
    .unique();
  if (upload === null || upload.ownerId !== me) {
    throw new ConvexError("That photo isn't one you uploaded. Add it again.");
  }
  await ctx.db.delete("uploads", upload._id);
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
