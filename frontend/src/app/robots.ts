import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const disallow = [
    "/admin",
    "/store/admin",
    "/api/",
    "/blog/api/",
    "/mag/search",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/*/list",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/mag/"],
        disallow,
      },
      {
        userAgent: ["OAI-SearchBot", "PerplexityBot", "Claude-SearchBot"],
        allow: ["/", "/mag/"],
        disallow,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
