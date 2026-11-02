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

type PhotoType = NonNullable<ReturnType<typeof photoType>>;

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/**
 * Whether the photo carries EXIF or XMP, where cameras and phones write
 * details such as the GPS position it was taken at. The public list shows
 * photos to anyone, so a lender's home could be found from one (RULE-005).
 * Walks the file's blocks as image readers do: JPEG segments up to the
 * image data, PNG chunks, WebP chunks.
 */
export function hasHiddenDetails(bytes: Uint8Array, type: PhotoType): boolean {
  if (type === "image/jpeg") {
    let at = 2;
    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]!;
      if (marker === 0xda) break; // Start of the image data.
      if (marker === 0xff || (marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) {
        at += marker === 0xff ? 1 : 2; // Fill byte, or a marker without length.
        continue;
      }
      const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
      if (length < 2) break;
      const body = ascii(bytes, at + 4, 29);
      if (
        marker === 0xe1 &&
        (body.startsWith("Exif") || body.startsWith("http://ns.adobe.com/xap/"))
      ) {
        return true;
      }
      at += 2 + length;
    }
    return false;
  }
  if (type === "image/png") {
    let at = 8;
    while (at + 8 <= bytes.length) {
      const length = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(0);
      const chunk = ascii(bytes, at + 4, 4);
      if (chunk === "IEND") break;
      if (chunk === "eXIf") return true;
      if (
        ["iTXt", "tEXt", "zTXt"].includes(chunk) &&
        ascii(bytes, at + 8, 17) === "XML:com.adobe.xmp"
      ) {
        return true;
      }
      at += 12 + length;
    }
    return false;
  }
  let at = 12;
  while (at + 8 <= bytes.length) {
    const chunk = ascii(bytes, at, 4);
    if (chunk === "EXIF" || chunk === "XMP ") return true;
    const length = new DataView(bytes.buffer, bytes.byteOffset + at + 4, 4).getUint32(0, true);
    at += 8 + length + (length % 2);
  }
  return false;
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
