import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // The shared translations are TypeScript source in the npm workspace (packages/i18n).
  transpilePackages: ["@ekipa/i18n"],
};

export default nextConfig;
