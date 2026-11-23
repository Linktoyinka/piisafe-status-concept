import { notFound } from "next/navigation";
import { PreviewOverview } from "@/components/console/Preview";
import { isRegionId, regionLabel } from "@/data/regions";
import { getConsole } from "@/lib/server/console-data";

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }) {
  const { region } = await params;
  return { title: `Preview, ${regionLabel(region)} region` };
}

export default async function PreviewRegionPage({ params }: { params: Promise<{ region: string }> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { region } = await params;
  if (!isRegionId(region)) notFound();
  return <PreviewOverview ctx={ctx} view={region} />;
}
