import { clerkMiddleware } from "@clerk/nextjs/server";

// Next.js 16 calls this file "proxy" (it was "middleware" before). Clerk reads
// the session here so pages know who is signed in. It protects no route: the
// signed-in pages render no data on the server, SignedInGate shows signed-out
// visitors a sign-in button, and Convex enforces every rule (RULE-001).

// The Convex deployment the browser talks to, over HTTPS and a WebSocket.
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
const convexOrigins = convexUrl ? [convexUrl, convexUrl.replace(/^http/, "ws")] : [];

export default clerkMiddleware({
  // A Content-Security-Policy on every page. Clerk's defaults allow its own
  // scripts, frames and API. "strict" adds a nonce per request, which Next.js
  // puts on its own scripts, so no other inline script runs. No site can
  // frame these pages, and plugins and <base> tags are refused.
  contentSecurityPolicy: {
    strict: true,
    directives: {
      "connect-src": convexOrigins,
      // Clerk draws some decorations as inline SVG images; tool photos come
      // from the Convex deployment's storage, and a picked photo is previewed
      // from the browser's memory before it is saved.
      "img-src": ["data:", "blob:", ...(convexUrl ? [convexUrl] : [])],
      "frame-ancestors": ["none"],
      "object-src": ["none"],
      "base-uri": ["self"],
    },
  },
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes.
    "/(api|trpc)(.*)",
  ],
};
