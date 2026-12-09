import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the native/CommonJS database, queue, and storage drivers out of the
  // server bundle so the API routes can use them in the Node.js runtime.
  serverExternalPackages: ['mysql2', 'ioredis', 'bullmq', 'minio', 'swagger-ui-dist'],
  async headers() {
    return [
      {
        // Prevent the browser from caching the compiled wasm artifacts,
        // so a rebuild is always picked up after a normal refresh.
        source: "/wasm/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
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
