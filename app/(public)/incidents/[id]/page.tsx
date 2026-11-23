import { notFound } from "next/navigation";
import { IncidentArticle } from "@/components/IncidentArticle";
import { AS_OF, INCIDENTS, incidentById } from "@/data/incidents";
import type { Metadata } from "next";

export const dynamicParams = false;

export function generateStaticParams() {
  return INCIDENTS.map((i) => ({ id: i.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: incidentById(id)?.title ?? "Incident" };
}

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const inc = incidentById(id);
  if (!inc) notFound();
  return <IncidentArticle inc={inc} asOf={AS_OF} />;
}
