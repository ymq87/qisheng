import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/works", "/discover"],
        disallow: ["/admin", "/api", "/account", "/favorites", "/history", "/login", "/register", "/forbidden"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
