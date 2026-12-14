// Structured data for search engines (lib/seo.ts). `<` is escaped so no text can end the script tag
// early (Next's own guide: node_modules/next/dist/docs, json-ld.md).
export default function JsonLd({ data }: { data: object | null }) {
  if (!data) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
