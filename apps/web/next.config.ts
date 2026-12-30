import type { NextConfig } from "next";

const realtimeUrl =
  process.env.REALTIME_URL ?? process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  transpilePackages: ["@dmk/bots", "@dmk/config", "@dmk/content", "@dmk/engine", "@dmk/protocol"],
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${realtimeUrl.replace(/\/+$/, "")}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
