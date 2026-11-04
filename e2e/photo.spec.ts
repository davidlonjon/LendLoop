import { expect, test, type Locator } from "@playwright/test";
import { signedIn } from "./session";
import { hasClerkKeys, lenderEmail, NO_CLERK_KEYS, NO_TEST_USERS } from "./settings";

test.skip(!hasClerkKeys, NO_CLERK_KEYS);
test.skip(!lenderEmail, NO_TEST_USERS);

// A real PNG, 4 by 3 green pixels, and a text file that claims to be a PNG.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAFElEQVR42mPkrgplgAEmBiSAwgEAH9QA4J2DaW0AAAAASUVORK5CYII=",
  "base64",
);
const notAPhoto = Buffer.from("<!doctype html><title>Not a photo</title>");
// A JPEG as a phone saves it, with the GPS position where it was taken.
const phonePhoto = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/4QCgRXhpZgAATU0AKgAAAAgAAgEPAAIAAAALAAAAJoglAAQAAAABAAAAMgAAAABQaG9uZU1ha2VyAAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAaAADAAIAAAACRQAAAAAEAAUAAAADAAAAgAAAAAAAAAAwAAAAAQAAADMAAAABAAAAGAAAAAEAAAACAAAAAQAAABUAAAABAAAAAwAAAAH/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAEAAYDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDTooor+cj99P/Z",
  "base64",
);

/** The image has loaded: the page's Content-Security-Policy let it through. */
async function expectLoaded(image: Locator) {
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
}

// RULE-005 and RULE-006, in the browser: a file that isn't an image is
// refused, a phone photo is stored without its location, the photo shows on
// the listing and the tool's page, and Remove photo takes it off.
test("a lender adds a photo to a listing, stored without its hidden details, then removes it", async ({
  browser,
}) => {
  const lender = await signedIn(browser, lenderEmail);
  const toolName = `Test sander ${Date.now()}`;

  await lender.goto("/listings?new=1");
  const form = lender.getByRole("dialog", { name: "List a tool" });
  const photo = form.locator('input[name="photo"]');

  // A file whose name and type say PNG but whose bytes don't is refused.
  await photo.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: notAPhoto });
  await expect(form.getByText("A photo must be a JPEG, PNG or WebP image.")).toBeVisible();

  // A phone photo with its GPS position: stored without it, nor any EXIF.
  await photo.setInputFiles({ name: "sander.jpg", mimeType: "image/jpeg", buffer: phonePhoto });
  const preview = form.getByRole("img", { name: "The photo you picked" });
  await expectLoaded(preview);
  const storedPhoto = await preview.evaluate(async (image: HTMLImageElement) => {
    const bytes = new Uint8Array(await (await fetch(image.src)).arrayBuffer());
    return String.fromCharCode(...bytes);
  });
  expect(storedPhoto.startsWith("\xff\xd8\xff")).toBe(true);
  expect(storedPhoto).not.toContain("Exif");
  expect(storedPhoto).not.toContain("PhoneMaker");

  await photo.setInputFiles({ name: "sander.png", mimeType: "image/png", buffer: png });
  await expectLoaded(preview);
  await form.getByLabel("Name").fill(toolName);
  await form.getByLabel(/^Short description/).fill("Listed by the photo test.");
  await form.getByRole("button", { name: "List it" }).click();

  const listing = lender.getByRole("listitem").filter({
    has: lender.getByRole("heading", { name: toolName }),
  });
  await expectLoaded(listing.locator("img"));
  await listing.getByRole("link", { name: "View" }).click();
  await expectLoaded(lender.getByRole("img", { name: `Photo of the ${toolName}` }));
  await expect(lender).toHaveTitle(`${toolName} · LendLoop`);

  // Remove photo, saved, brings back the category's picture.
  await lender.goto("/listings");
  await listing.getByRole("button", { name: "Edit" }).click();
  const edit = lender.getByRole("dialog", { name: `Edit ${toolName}` });
  await edit.getByRole("button", { name: "Remove photo" }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toHaveCount(0);
  await expect(listing.locator("img")).toHaveCount(0);

  // Clean up: the listing counts toward the limit.
  await listing.getByRole("button", { name: "Remove" }).click();
  await lender.getByRole("alertdialog").getByRole("button", { name: "Remove listing" }).click();
  await expect(lender.getByRole("heading", { name: toolName })).toHaveCount(0);
});
