import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, mutation } from "./_generated/server";
import { requireIdentity, requireUser } from "./lib/auth";
import { PHOTO_MAX_BYTES } from "./lib/model";
import { hasHiddenDetails, photoType } from "./lib/photos";

// Photos for listings (RULE-006). The browser sends the file here; Convex
// checks its size and its first bytes before storing it, and records who
// uploaded it until a listing is saved with it (lib/photos.ts claimPhoto).

/** Photos one user can have uploaded and not yet saved with a listing. */
const MAX_WAITING_UPLOADS = 10;
/** How long an upload not saved with a listing is kept. */
const KEEP_UNSAVED_MS = 24 * 60 * 60 * 1000;
const DELETE_BATCH = 100;

/**
 * Stores a JPEG, PNG or WebP of 5 MB at most, without hidden details (see
 * hasHiddenDetails), with the type its bytes show, and gives its ID, to save
 * with a listing, and its address, for the preview. The form draws each photo
 * again and keeps only the picture's blocks, so what it sends passes.
 */
export const upload = action({
  args: { bytes: v.bytes() },
  returns: v.object({ photoId: v.id("_storage"), url: v.string() }),
  handler: async (ctx, { bytes }) => {
    await requireIdentity(ctx);
    if (bytes.byteLength > PHOTO_MAX_BYTES) {
      throw new ConvexError("Keep the photo to 5 MB or less.");
    }
    const type = photoType(new Uint8Array(bytes));
    if (type === null) {
      throw new ConvexError("A photo must be a JPEG, PNG or WebP image.");
    }
    if (hasHiddenDetails(new Uint8Array(bytes), type)) {
      throw new ConvexError(
        "A photo can't carry hidden details, such as where it was taken. Add it from the form, which removes them.",
      );
    }
    const photoId = await ctx.storage.store(new Blob([bytes], { type }));
    try {
      await ctx.runMutation(internal.photos.recordUpload, { photoId });
    } catch (error) {
      await ctx.storage.delete(photoId);
      throw error;
    }
    const url = await ctx.storage.getUrl(photoId);
    if (url === null) {
      throw new ConvexError("That photo didn't upload. Try again.");
    }
    return { photoId, url };
  },
});

/** Who uploaded the photo, within the limit of photos waiting to be saved. */
export const recordUpload = internalMutation({
  args: { photoId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { photoId }) => {
    const me = await requireUser(ctx);
    const waiting = await ctx.db
      .query("uploads")
      .withIndex("by_owner", (q) => q.eq("ownerId", me._id))
      .take(MAX_WAITING_UPLOADS);
    if (waiting.length >= MAX_WAITING_UPLOADS) {
      throw new ConvexError(
        `You have ${MAX_WAITING_UPLOADS} photos waiting to be saved with a listing. Save one, or try again tomorrow.`,
      );
    }
    await ctx.db.insert("uploads", { ownerId: me._id, storageId: photoId });
    return null;
  },
});

/**
 * Deletes a photo picked in the form and then replaced, removed or left when
 * the form closed. Only an upload of the caller's not yet saved is deleted;
 * anything else is left alone.
 */
export const discardUpload = mutation({
  args: { photoId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { photoId }) => {
    const me = await requireUser(ctx);
    const upload = await ctx.db
      .query("uploads")
      .withIndex("by_storage", (q) => q.eq("storageId", photoId))
      .unique();
    if (upload !== null && upload.ownerId === me._id) {
      await ctx.db.delete("uploads", upload._id);
      await ctx.storage.delete(photoId);
    }
    return null;
  },
});

/** Daily: deletes uploads never saved with a listing, a day after they came. */
export const deleteUnsavedUploads = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db
      .query("uploads")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - KEEP_UNSAVED_MS))
      .take(DELETE_BATCH);
    for (const upload of old) {
      await ctx.db.delete("uploads", upload._id);
      await ctx.storage.delete(upload.storageId);
    }
    if (old.length === DELETE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.photos.deleteUnsavedUploads, {});
    }
    return null;
  },
});
