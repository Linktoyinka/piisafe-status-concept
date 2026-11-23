import type { MetadataRoute } from "next";

/** The whole site is noindex; the internal console is also kept out of crawlers entirely. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: ["/console", "/console/"] }],
  };
}
