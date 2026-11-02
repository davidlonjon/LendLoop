import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { borrowerEmail, hasClerkKeys, lenderEmail, NO_CLERK_KEYS, NO_TEST_USERS } from "./settings";

test.skip(!hasClerkKeys, NO_CLERK_KEYS);
test.skip(!lenderEmail || !borrowerEmail, NO_TEST_USERS);

/** A page signed in as this user, in a browser context of its own. */
async function signedIn(browser: Browser, emailAddress: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/");
  await clerk.signIn({ page, emailAddress });
  await page.goto("/tools");
  await expect(page.getByRole("heading", { name: "All tools" })).toBeVisible();
  return page;
}

/** The row of a request or loan in a list, by tool name. */
const row = (page: Page, toolName: string) =>
  page.getByRole("listitem").filter({ hasText: toolName });

test("a lender lists a tool, a borrower requests it from today, the lender approves it and marks it returned, and the borrower sees each status", async ({
  browser,
}) => {
  const lender = await signedIn(browser, lenderEmail);
  const borrower = await signedIn(browser, borrowerEmail);
  const toolName = `Test ladder ${Date.now()}`;

  // The lender lists a tool.
  await lender.goto("/listings");
  await lender
    .getByRole("button", { name: /^List (a|your first) tool$/ })
    .first()
    .click();
  await lender.getByLabel("Name").fill(toolName);
  await lender.getByLabel("Category").selectOption("Hand tools");
  await lender.getByLabel("Condition").selectOption("Good");
  await lender.getByLabel(/^Short description/).fill("Listed by the end-to-end test.");
  await lender.getByRole("button", { name: "List it" }).click();
  await expect(lender.getByRole("heading", { name: toolName })).toBeVisible();

  // The borrower finds it, opens its page and requests it for today, which
  // the calendar picks when it is free.
  await borrower.getByRole("searchbox", { name: "Search" }).fill(toolName);
  const card = borrower.getByRole("listitem").filter({
    has: borrower.getByRole("heading", { name: toolName }),
  });
  await card.getByRole("link", { name: "Request to borrow" }).click();
  await expect(borrower.getByRole("heading", { name: toolName, level: 1 })).toBeVisible();
  await expect(borrower.getByText("1 day")).toBeVisible();
  await borrower.getByRole("button", { name: "Send request" }).click();
  await expect(borrower.getByRole("heading", { name: "Request sent" })).toBeVisible();
  await borrower.goto("/requests");
  await expect(row(borrower, toolName).getByText("Pending", { exact: true })).toBeVisible();

  // The lender approves it; the borrower's page follows without a reload.
  await lender.goto("/incoming");
  await row(lender, toolName).getByRole("button", { name: "Approve" }).click();
  await expect(row(lender, toolName).getByText("Approved", { exact: true })).toBeVisible();
  await expect(row(borrower, toolName).getByText("Approved", { exact: true })).toBeVisible();

  // The loan starts today, so the lender can mark it returned.
  await row(lender, toolName).getByRole("button", { name: "Mark returned" }).click();
  await expect(row(lender, toolName).getByText("Returned", { exact: true })).toBeVisible();
  await expect(row(borrower, toolName).getByText("Returned", { exact: true })).toBeVisible();

  // Clean up: the lender removes the listing, which counts toward the limit.
  await lender.goto("/listings");
  const listing = lender.getByRole("listitem").filter({
    has: lender.getByRole("heading", { name: toolName }),
  });
  await listing.getByRole("button", { name: "Remove" }).click();
  await lender.getByRole("alertdialog").getByRole("button", { name: "Remove listing" }).click();
  await expect(lender.getByRole("heading", { name: toolName })).toHaveCount(0);
});
