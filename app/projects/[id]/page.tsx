import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SubPage from "@/components/subpage/SubPage";
import { projects } from "@/content/projects";
import JsonLd from "@/components/JsonLd";
import { projectJsonLd, subPageMetadata } from "@/lib/seo";

// A project's own page, for direct links and reloads (docs/vision.md §18). Opened from the
// journey, the intercepted version in app/@modal shows instead.
export function generateStaticParams() {
  return projects.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return subPageMetadata(`/projects/${id}`);
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = projects.find((p) => p.id === id);
  if (!project) notFound();
  return (
    <>
      <JsonLd data={projectJsonLd(project)} />
      <SubPage kind="project" id={id} mode="page" />
    </>
  );
}
