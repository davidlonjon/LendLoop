import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // convex-test runs Convex functions in the same runtime Convex uses.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
    include: ["convex/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["convex/**/*.ts"],
      exclude: ["convex/_generated/**", "convex/**/*.test.ts", "convex/test.*.ts"],
      // A little below the coverage on 2026-11-01, so CI fails if it drops.
      thresholds: { statements: 95, branches: 85, functions: 95, lines: 95 },
    },
  },
});
