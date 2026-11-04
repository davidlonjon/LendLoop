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
  // scripts, frames and API, and also Stripe and Google Maps, which the app
  // doesn't use and the helper can't drop; the owner chose to keep the helper,
  // which Clerk keeps current, over a policy written by hand (2026-11-03).
  // "strict" adds a nonce per request, which Next.js puts on its own scripts,
  // so no other inline script runs. No site can frame these pages, and
  // plugins and <base> tags are refused.
  contentSecurityPolicy: {
    strict: true,
    directives: {
      "connect-src": convexOrigins,
      // Clerk draws some decorations as inline SVG images; tool photos,
      // previews included, come from the Convex deployment's storage.
      "img-src": ["data:", ...(convexUrl ? [convexUrl] : [])],
      "frame-ancestors": ["none"],
      "object-src": ["none"],
      "base-uri": ["self"],
    },
  },
});

export const config = {
  matcher: [
    // Every path but Next.js's built files, its image optimizer and the two
    // icons, as in Next.js's guide to Content-Security-Policy. Clerk's usual
    // matcher also skips any path that ends like a file name, but a page such
    // as /tools/x.png still renders the app, and it would get no policy.
    "/((?!_next/static|_next/image|favicon.ico|icon.svg).*)",
  ],
};
