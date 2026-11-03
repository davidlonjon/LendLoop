import { photoType, withoutHiddenDetails } from "@/convex/lib/photos";

/** The longest side of a photo once prepared, in pixels. */
const MAX_SIDE = 1600;

/**
 * Draws the picked photo again, at most MAX_SIDE pixels on its longest side,
 * in the same format, then keeps only the picture's blocks. The new file
 * holds none of the hidden details (EXIF, XMP) that phones add, such as where
 * it was taken, which Convex refuses (RULE-005): the drawing leaves them out,
 * and the blocks a browser adds to it go too, since Safari adds EXIF with the
 * picture's size and colors. Phone photos come out well under 5 MB too.
 * Fails for a file the browser can't read as an image.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  // Turned upright as the photo's own orientation says.
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No canvas to draw the photo on.");
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const drawn = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo couldn't be drawn."))),
      file.type,
      0.9,
    );
  });
  const bytes = new Uint8Array(await drawn.arrayBuffer());
  const type = photoType(bytes);
  // Another type is left for Convex to refuse, with its message.
  return type === null ? drawn : new Blob([withoutHiddenDetails(bytes, type)], { type });
}
