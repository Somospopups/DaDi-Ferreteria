import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server Actions origin allowlist: localhost + the sandbox preview proxy (https://<port>-<id>.e2b.app)
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000", "*.e2b.app"],
    },
  },
};

export default nextConfig;
