import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/import",
        destination: "/api/import",
      },
    ];
  },
};

export default nextConfig;
