"use client";

import { Show } from "@clerk/nextjs";
import type { ComponentProps } from "react";

/**
 * Clerk's <Show>, drawn in the browser, so it follows a sign-in as it happens,
 * like the header's. On a server page, <Show> is drawn once from the request's
 * cookies, and could disagree with the header after signing in.
 */
export function ClientShow(props: ComponentProps<typeof Show>) {
  return <Show {...props} />;
}
