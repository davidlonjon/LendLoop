import { expect, test } from "@playwright/test";
import { hasClerkKeys, NO_CLERK_KEYS } from "./settings";

test.skip(!hasClerkKeys, NO_CLERK_KEYS);

// RULE-005, in the browser: run after the seed, so that tools are listed.
test("signed out, the home page shows the tools available today without owner details", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in to lend or borrow" })).toBeVisible();
  const tools = page
    .locator("section", { has: page.getByRole("heading", { name: "Available today" }) })
    .getByRole("listitem");
  await expect(tools.first()).toBeVisible();

  // Each tool shows its picture, its name and its category, nothing else.
  for (const tool of await tools.all()) {
    await expect(tool.locator("span")).toHaveCount(2);
  }
  const text = await page.locator("main").innerText();
  expect(text).not.toContain("@");
  expect(text).not.toContain("Lent by");
  await expect(page.getByRole("button", { name: "Request to borrow" })).toHaveCount(0);
});
