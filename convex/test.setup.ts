/// <reference types="vite/client" />

// Every Convex module, for convex-test. Files with two dots (tests, this file)
// are left out, as the Convex CLI leaves them out of deployments.
export const modules = import.meta.glob(["./**/*.*s", "!./**/*.*.*s"]);
