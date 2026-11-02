import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { SignedInGate } from "@/components/SignedInGate";

// Pages for signed-in users, in the app's frame. SignedInGate shows signed-out
// visitors a sign-in button instead; Convex refuses their calls anyway
// (RULE-001). Errors are shown by app/error.tsx.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <SignedInGate>{children}</SignedInGate>
    </AppShell>
  );
}
