import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isSignedInPage = createRouteMatcher([
  "/tools(.*)",
  "/listings(.*)",
  "/requests(.*)",
  "/incoming(.*)",
  "/admin(.*)",
]);

// Next.js 16 calls this file "proxy" (it was "middleware" before). Clerk reads
// the session here so pages know who is signed in, and sends signed-out
// visitors of signed-in pages to sign in. That is for convenience only: the
// rules are enforced in Convex (RULE-001).
export default clerkMiddleware(async (auth, request) => {
  if (isSignedInPage(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
