import type { Region, RegionId } from "@/lib/types";

export const REGIONS: Region[] = [
  { id: "us", label: "US", name: "the US region" },
  { id: "eu", label: "EU", name: "the EU region" },
  { id: "uk", label: "UK", name: "the UK region" },
  { id: "canada", label: "Canada", name: "the Canada region" },
  { id: "apac", label: "APAC", name: "the APAC region" },
];

export const REGION_IDS: RegionId[] = REGIONS.map((r) => r.id);

export function regionLabel(id: string): string {
  if (id === "global") return "Global";
  return REGIONS.find((r) => r.id === id)?.label ?? id;
}

export function isRegionId(id: string): id is RegionId {
  return (REGION_IDS as string[]).includes(id);
}
