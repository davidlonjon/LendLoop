import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep `next dev` from appending its own block to the project's AGENTS.md.
  agentRules: false,
  // Don't announce the framework in an X-Powered-By header.
  poweredByHeader: false,
  // On every response, static files included. The Content-Security-Policy is
  // set per page in proxy.ts, since it carries a nonce.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // For browsers that don't read the policy's frame-ancestors.
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
