import type { Metadata } from "next";
import { aboutParts } from "@/content/about";
import { contact, type ContactLink } from "@/content/contact";
import { education } from "@/content/education";
import { projects, type Project } from "@/content/projects";
import { site } from "@/content/site";

// What search engines and link previews are told (server only). All of it comes from content/.
// The rule: nothing marked TODO(content) goes into a title, a description, a link preview, the
// structured data or the sitemap. A sub-page with placeholder text in it asks not to be listed and
// stays out of the sitemap; once its text is written, it joins by itself. (The home page is listed
// either way, so the placeholders still on it can be read: write them before launch.)

/** Is everything in this piece of content written? */
export const isWritten = (content: unknown) => !JSON.stringify(content).includes("TODO(content)");

type SubPageInfo = { path: string; title: string; summary: string; ready: boolean };

export const subPages: readonly SubPageInfo[] = [
  ...projects.map((p) => ({ path: `/projects/${p.id}`, title: p.title, summary: p.summary, ready: isWritten(p) })),
  ...education.timeline.map((year) => ({
    path: `/education/${year.id}`,
    title: year.when,
    summary: education.yearPage.summary,
    ready: isWritten([year, education.yearPage]),
  })),
  ...aboutParts.map((part) => ({ path: `/about/${part.id}`, title: part.title, summary: part.page.summary, ready: isWritten(part) })),
];

// A page that sets its own link preview loses the site's card (app/opengraph-image.tsx), so it names it.
const shareCard = { width: 1200, height: 630, alt: `${site.name}: ${site.epithet}` };

/** A sub-page's own title, description, address and link preview. */
export function subPageMetadata(path: string): Metadata {
  const page = subPages.find((p) => p.path === path);
  if (!page) return { title: site.name };
  const title = `${page.title} · ${site.name}`;
  const description = page.ready ? page.summary : site.description;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...sharedOpenGraph, title, description, url: path, images: [{ ...shareCard, url: "/opengraph-image" }] },
    twitter: { card: "summary_large_image", title, description, images: [{ ...shareCard, url: "/twitter-image" }] },
    ...(page.ready ? {} : { robots: { index: false, follow: true } }),
  };
}

export const sharedOpenGraph = { type: "website", siteName: site.name, locale: "en_CA" } as const;

/** Structured data (JSON-LD, schema.org): what the home page is, for search engines and AI tools. */
export function homeJsonLd() {
  const person = `${site.url}/#person`;
  const website = `${site.url}/#website`;
  // His profiles join by themselves once their links are filled in (content/contact.ts).
  const links: readonly ContactLink[] = contact.links;
  const profiles = links.filter((link) => link.profile && link.href.startsWith("https://")).map((link) => link.href);
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": website, url: site.url, name: site.name, description: site.description, inLanguage: "en-CA", author: { "@id": person } },
      {
        "@type": "ProfilePage",
        "@id": `${site.url}/#page`,
        url: site.url,
        isPartOf: { "@id": website },
        mainEntity: { "@type": "Person", "@id": person, name: site.name, url: site.url, ...(profiles.length ? { sameAs: profiles } : {}) },
      },
    ],
  };
}

/** Structured data for a project's own page, or nothing while its text is still a placeholder. */
export function projectJsonLd(project: Project) {
  if (!isWritten(project)) return null;
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: project.title,
    description: project.summary,
    url: `${site.url}/projects/${project.id}`,
    author: { "@type": "Person", "@id": `${site.url}/#person`, name: site.name, url: site.url },
  };
}
