import { clerkMiddleware } from "@clerk/nextjs/server";

// Next.js 16 calls this file "proxy" (it was "middleware" before). Clerk reads
// the session here so pages and server components know who is signed in.
// Access rules are not enforced here but in Convex (RULE-001).
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
