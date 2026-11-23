import type { Incident } from "@/lib/types";

/**
 * Seeded incidents with the published console layer on top: changed seeded
 * incidents are replaced in place, new ones go first (newest first).
 * Kept tiny because the public pages load it.
 */
export function mergeIncidents(seed: Incident[], patches: Incident[]): Incident[] {
  if (!patches.length) return seed;
  const byId = new Map(patches.map((p) => [p.id, p]));
  const seedIds = new Set(seed.map((s) => s.id));
  const added = patches.filter((p) => !seedIds.has(p.id)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return [...added, ...seed.map((i) => byId.get(i.id) ?? i)];
}
