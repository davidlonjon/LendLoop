"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";
import { EnsureCurrentUser } from "./EnsureCurrentUser";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. Run `npx convex dev` first.");
}
const convex = new ConvexReactClient(convexUrl);

// Sends the Clerk session token with every Convex call, so Convex knows the
// caller from ctx.auth.
export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <EnsureCurrentUser />
      {children}
    </ConvexProviderWithClerk>
  );
}
