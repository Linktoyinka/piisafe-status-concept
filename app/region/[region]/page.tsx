import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Overview } from "@/components/Overview";
import { REGIONS, isRegionId, regionLabel } from "@/data/regions";

export const dynamicParams = false;

export function generateStaticParams() {
  return REGIONS.map((r) => ({ region: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }): Promise<Metadata> {
  const { region } = await params;
  return { title: `${regionLabel(region)} region` };
}

export default async function RegionPage({ params }: { params: Promise<{ region: string }> }) {
  const { region } = await params;
  if (!isRegionId(region)) notFound();
  return <Overview view={region} />;
}
