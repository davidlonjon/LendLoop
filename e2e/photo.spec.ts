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

/** The image has loaded: the page's Content-Security-Policy let it through. */
async function expectLoaded(image: Locator) {
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
}

// RULE-006, in the browser: Convex checks the file itself, the photo shows on
// the listing and the tool's page, and Remove photo takes it off.
test("a lender adds a photo to a listing, which Convex checks, then removes it", async ({
  browser,
}) => {
  const lender = await signedIn(browser, lenderEmail);
  const toolName = `Test sander ${Date.now()}`;

  await lender.goto("/listings?new=1");
  const form = lender.getByRole("dialog", { name: "List a tool" });
  const photo = form.locator('input[name="photo"]');

  // A file whose name and type say PNG but whose bytes don't: Convex refuses it.
  await photo.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: notAPhoto });
  await expect(form.getByText("A photo must be a JPEG, PNG or WebP image.")).toBeVisible();

  await photo.setInputFiles({ name: "sander.png", mimeType: "image/png", buffer: png });
  await expectLoaded(form.getByRole("img", { name: "The photo you picked" }));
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
