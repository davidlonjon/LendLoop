import { clerk } from "@clerk/testing/playwright";
import { expect, type Browser, type Page } from "@playwright/test";

/** A page signed in as this user, in a browser context of its own. */
export async function signedIn(browser: Browser, emailAddress: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress });
  await page.goto("/tools");
  await expect(page.getByRole("heading", { name: "All tools" })).toBeVisible();
  return page;
}
