import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@dmk/bots", "@dmk/config", "@dmk/content", "@dmk/engine", "@dmk/protocol"],
  poweredByHeader: false,
};

export default nextConfig;
