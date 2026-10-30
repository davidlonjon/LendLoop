import type { AuthConfig } from "convex/server";

// Convex accepts tokens issued by this Clerk app for the "convex" audience,
// which Clerk's Convex integration sets on every session token.
export default {
  providers: [
    {
      domain: process.env.CLERK_FRONTEND_API_URL!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
