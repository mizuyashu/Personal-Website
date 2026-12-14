import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { subPages } from "@/lib/seo";

// /sitemap.xml: the journey, and each sub-page whose text is written (lib/seo.ts).
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: site.url }, ...subPages.filter((page) => page.ready).map((page) => ({ url: `${site.url}${page.path}` }))];
}
