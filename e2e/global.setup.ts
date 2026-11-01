import { clerkSetup } from "@clerk/testing/playwright";
import { hasClerkKeys, NO_CLERK_KEYS } from "./settings";

/** Gets a Clerk testing token, which lets the tests past Clerk's bot protection. */
export default async function globalSetup() {
  if (!hasClerkKeys) {
    console.warn(NO_CLERK_KEYS);
    return;
  }
  await clerkSetup();
}
