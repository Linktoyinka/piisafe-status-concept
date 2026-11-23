import { notFound } from "next/navigation";
import { PREVIEW_BASE, PreviewFrame } from "@/components/console/Preview";
import { IncidentArticle } from "@/components/IncidentArticle";
import { getConsole } from "@/lib/server/console-data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getConsole();
  const { id } = await params;
  return { title: `Preview, ${ctx?.incidents.find((i) => i.id === id)?.title ?? "incident"}` };
}

export default async function PreviewIncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { id } = await params;
  const inc = ctx.incidents.find((i) => i.id === id);
  if (!inc) notFound();
  return (
    <PreviewFrame>
      <IncidentArticle inc={inc} asOf={ctx.now} backHref={PREVIEW_BASE} />
    </PreviewFrame>
  );
}
