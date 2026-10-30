import type { ReactNode } from "react";
import { SignedInGate } from "@/components/SignedInGate";

// Pages for signed-in users. proxy.ts sends signed-out visitors to sign in.
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <SignedInGate>{children}</SignedInGate>
    </main>
  );
}
