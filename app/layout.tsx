import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requestNonce } from "@/lib/nonce";
import { themeScript } from "@/lib/theme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don't.",
};

// Clerk's sign-in and account screens in LendLoop's colours and font, in
// both themes: the variables read the tokens in globals.css.
const clerkAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBackground: "var(--card)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorMuted: "var(--muted)",
    colorInput: "var(--card)",
    colorInputForeground: "var(--foreground)",
    colorBorder: "var(--border)",
    colorNeutral: "var(--foreground)",
    colorDanger: "var(--destructive)",
    fontFamily: "inherit",
    borderRadius: "0.75rem",
  },
  elements: {
    // The account button in the sidebar: the avatar, then the name.
    userButtonBox: "flex-row-reverse gap-3",
    userButtonOuterIdentifier: "text-sm font-semibold text-foreground",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = await requestNonce();
  return (
    // The theme script sets the `dark` class before React loads, hence the
    // warning suppressed on <html>.
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        {/* `dynamic` puts the nonce from proxy.ts on Clerk's scripts, so the
            Content-Security-Policy lets them load. */}
        <ClerkProvider dynamic appearance={clerkAppearance}>
          <ConvexClientProvider>
            <TooltipProvider>
              {children}
              <Toaster />
            </TooltipProvider>
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
