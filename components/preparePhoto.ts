/** The longest side of a photo once prepared, in pixels. */
const MAX_SIDE = 1600;

/**
 * Draws the picked photo again, at most MAX_SIDE pixels on its longest side,
 * in the same format. The new file holds the picture only: none of the hidden
 * details (EXIF, XMP) that phones add, such as where it was taken, which
 * Convex refuses (RULE-005). Phone photos come out well under 5 MB too.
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
  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo couldn't be drawn."))),
      file.type,
      0.9,
    );
  });
}
