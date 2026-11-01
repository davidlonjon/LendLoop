import type { ReactNode } from "react";
import { SignedInGate } from "@/components/SignedInGate";

// Pages for signed-in users. SignedInGate shows signed-out visitors a sign-in
// button instead; Convex refuses their calls anyway (RULE-001). Errors are
// shown by app/error.tsx.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <SignedInGate>{children}</SignedInGate>
    </main>
  );
}
