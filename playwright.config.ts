import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The Clerk keys come from .env.local, as for the app, and the test users'
// emails from E2E_LENDER_EMAIL and E2E_BORROWER_EMAIL (README).
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

// End-to-end tests, run by hand with `npm run test:e2e` against `npm run dev`
// and the local Convex deployment, both already running. CI doesn't run them:
// they need a Clerk instance with test users.
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global.setup.ts",
  // One flow at a time, against one shared deployment.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    // Behind a proxy, the browser reaches Clerk through it, and the app directly.
    ...(process.env.HTTPS_PROXY && {
      proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" },
    }),
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Safari's engine draws photos differently: the photo flow runs in it too.
    { name: "webkit", use: { ...devices["Desktop Safari"] }, testMatch: "photo.spec.ts" },
  ],
});
