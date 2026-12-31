import type { NextConfig } from "next";

const apiOrigin = process.env.API_URL ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    unoptimized: true,
  },
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/admin/:path*", headers: noindex },
      { source: "/store/admin/:path*", headers: noindex },
      { source: "/store/setup", headers: noindex },
      { source: "/login", headers: noindex },
      { source: "/forgot-password", headers: noindex },
      { source: "/reset-password", headers: noindex },
      { source: "/:store/list", headers: noindex },
    ];
  },
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [
      { source: "/api/:path*", destination: `${apiOrigin}/api/:path*` },
      { source: "/media/:path*", destination: `${apiOrigin}/media/:path*` },
    ];
  },
};

export default nextConfig;
