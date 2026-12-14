import type { MetadataRoute } from "next";
import { site } from "@/content/site";

// /robots.txt: everything may be read. Pages that shouldn't be listed say so themselves (lib/seo.ts):
// blocking them here would stop search engines from ever seeing that.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${site.url}/sitemap.xml` };
}
