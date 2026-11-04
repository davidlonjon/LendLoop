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

/** A run of the file's bytes, from start up to end, and whether it is part of the picture. */
type Block = { start: number; end: number; picture: boolean };

/**
 * The photo's blocks, read as image readers do: JPEG segments up to the image
 * data, then the data up to its end marker; PNG chunks up to the end chunk;
 * WebP chunks within the size its header gives. A block isn't part of the
 * picture when it holds EXIF or XMP, where cameras and phones write details
 * such as the GPS position a photo was taken at, IPTC, comments or text,
 * which can name a place, or when it comes after the image's end, where
 * phones put a second image with its own EXIF.
 */
function blocksOf(bytes: Uint8Array, type: PhotoType): Block[] {
  const blocks: Block[] = [];
  /** Records a block, cut at the file's end, and returns where the next starts. */
  const add = (start: number, end: number, picture: boolean) => {
    const cut = Math.min(end, bytes.length);
    if (cut > start) blocks.push({ start, end: cut, picture });
    return cut;
  };
  if (type === "image/jpeg") {
    let at = add(0, 2, true);
    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]!;
      if (marker === 0xda) {
        // The image data. Its end marker, 0xFF 0xD9, can't occur inside it,
        // so whatever follows the first one is something else.
        let end = at + 2;
        while (end + 1 < bytes.length && !(bytes[end] === 0xff && bytes[end + 1] === 0xd9)) {
          end++;
        }
        add(add(at, end + 2, true), bytes.length, false);
        return blocks;
      }
      if (marker === 0xff || (marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) {
        at = add(at, at + (marker === 0xff ? 1 : 2), true); // Fill byte, or a marker without length.
        continue;
      }
      const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
      if (length < 2) break;
      const body = ascii(bytes, at + 4, 29);
      const details =
        (marker === 0xe1 &&
          (body.startsWith("Exif") || body.startsWith("http://ns.adobe.com/xap/"))) ||
        marker === 0xed || // IPTC, in Photoshop's block.
        marker === 0xfe; // A comment.
      at = add(at, at + 2 + length, !details);
    }
    add(at, bytes.length, true);
    return blocks;
  }
  if (type === "image/png") {
    let at = add(0, 8, true);
    while (at + 8 <= bytes.length) {
      const length = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(0);
      const chunk = ascii(bytes, at + 4, 4);
      // EXIF, and text of any kind, XMP included.
      at = add(at, at + 12 + length, !["eXIf", "iTXt", "tEXt", "zTXt"].includes(chunk));
      if (chunk === "IEND") {
        add(at, bytes.length, false);
        return blocks;
      }
    }
    add(at, bytes.length, true);
    return blocks;
  }
  // "RIFF", the size of what follows it, then "WEBP" and the chunks.
  const end =
    8 + Math.max(4, new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0, true));
  let at = add(0, 12, true);
  while (at + 8 <= Math.min(end, bytes.length)) {
    const chunk = ascii(bytes, at, 4);
    const length = new DataView(bytes.buffer, bytes.byteOffset + at + 4, 4).getUint32(0, true);
    const next = Math.min(at + 8 + length + (length % 2), end);
    at = add(at, next, chunk !== "EXIF" && chunk !== "XMP ");
  }
  add(add(at, end, true), bytes.length, false);
  return blocks;
}

/**
 * Whether the photo carries anything besides the picture (see blocksOf). The
 * public list shows photos to anyone, so a lender's home could be found from
 * one (RULE-005).
 */
export function hasHiddenDetails(bytes: Uint8Array, type: PhotoType): boolean {
  return blocksOf(bytes, type).some((block) => !block.picture);
}

/**
 * The photo with its picture's blocks only. The form sends this after
 * redrawing a photo, since a browser can add blocks to the file it draws:
 * Safari adds EXIF, with the picture's size and colors, and an empty IPTC
 * block, which Convex would refuse.
 */
export function withoutHiddenDetails(bytes: Uint8Array, type: PhotoType): Uint8Array<ArrayBuffer> {
  const kept = blocksOf(bytes, type).filter((block) => block.picture);
  const result = new Uint8Array(kept.reduce((size, { start, end }) => size + end - start, 0));
  let at = 0;
  for (const { start, end } of kept) {
    result.set(bytes.subarray(start, end), at);
    at += end - start;
  }
  if (type === "image/webp") {
    // The header gives the size of what follows it, and an extended WebP's
    // VP8X chunk says whether EXIF (0x08) and XMP (0x04) follow.
    new DataView(result.buffer).setUint32(4, result.length - 8, true);
    if (ascii(result, 12, 4) === "VP8X") {
      result[20] = result[20]! & ~0x0c;
    }
  }
  return result;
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
