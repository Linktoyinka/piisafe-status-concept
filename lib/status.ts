import type { Component, DayRecord, Impact, Incident, RegionId, RegionKey, Status, StatusOverride, View } from "./types";

/** Higher is worse. Maintenance sits just above operational: it is planned work, not a failure. */
export const STATUS_RANK: Record<Status, number> = {
  operational: 0,
  maintenance: 1,
  degraded: 2,
  partial: 3,
  major: 4,
};

export const STATUS_LABEL: Record<Status, string> = {
  operational: "Operational",
  maintenance: "Under maintenance",
  degraded: "Degraded performance",
  partial: "Partial outage",
  major: "Major outage",
};

/**
 * Share of each minute that counts as downtime. Degraded performance and
 * planned maintenance are shown on the bars but do not count against uptime,
 * a partial outage counts as 30% down, a major outage as fully down.
 */
export const DOWNTIME_WEIGHT: Record<Impact, number> = {
  maintenance: 0,
  degraded: 0,
  partial: 0.3,
  major: 1,
};

const DAY_MS = 86_400_000;

export function worst(statuses: Iterable<Status>): Status {
  let result: Status = "operational";
  for (const s of statuses) if (STATUS_RANK[s] > STATUS_RANK[result]) result = s;
  return result;
}

/** UTC calendar days, oldest first, ending on the day that contains `asOf`. */
export function dayRange(asOf: string, days: number): string[] {
  const end = Date.parse(asOf.slice(0, 10) + "T00:00:00Z");
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(new Date(end - i * DAY_MS).toISOString().slice(0, 10));
  return out;
}

/** Minutes of overlap between [aStart, aEnd) and [bStart, bEnd), all epoch ms. */
export function overlapMinutes(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart)) / 60_000;
}

/** The region keys a component is tracked under. */
export function regionKeysFor(component: Component, regions: RegionId[]): RegionKey[] {
  return component.scope === "global" ? ["global"] : regions;
}

function affects(incident: Incident, componentId: string, region: RegionKey): boolean {
  return incident.components.includes(componentId) && incident.regions.includes(region);
}

/** An incident's impact window, clipped to `asOf` (open incidents run until now). */
function windowOf(incident: Incident, asOfMs: number): [number, number] {
  const start = Date.parse(incident.startedAt);
  const end = incident.resolvedAt ? Date.parse(incident.resolvedAt) : asOfMs;
  return [start, Math.min(end, asOfMs)];
}

/** One component in one region, day by day. */
export function componentDays(componentId: string, region: RegionKey, incidents: Incident[], asOf: string, days = 90): DayRecord[] {
  const asOfMs = Date.parse(asOf);
  const relevant = incidents.filter((i) => affects(i, componentId, region));
  return dayRange(asOf, days).map((date) => {
    const dayStart = Date.parse(date + "T00:00:00Z");
    // Today only counts up to now, so a fresh outage is not diluted by future minutes.
    const dayEnd = Math.min(dayStart + DAY_MS, asOfMs);
    const dayMinutes = Math.max(1, (dayEnd - dayStart) / 60_000);
    let down = 0;
    const statuses: Status[] = [];
    const incidentIds: string[] = [];
    for (const inc of relevant) {
      const [s, e] = windowOf(inc, asOfMs);
      const mins = overlapMinutes(s, e, dayStart, dayEnd);
      if (mins <= 0) continue;
      statuses.push(inc.impact);
      incidentIds.push(inc.id);
      down += mins * DOWNTIME_WEIGHT[inc.impact];
    }
    return {
      date,
      status: worst(statuses),
      uptime: Math.max(0, 1 - down / dayMinutes),
      incidentIds,
    };
  });
}

/**
 * Combine several regions' day records into one bar for the "All regions" view.
 * Status per day is the worst region; uptime is the mean across regions, so
 * one region down for an hour is not shown as everyone down for an hour.
 */
export function mergeDays(series: DayRecord[][]): DayRecord[] {
  const [first] = series;
  if (!first) return [];
  if (series.length === 1) return first;
  return first.map((d0, i) => {
    // Every series covers the same days, so index i exists in each.
    const day = series.map((s) => s[i]!);
    return {
      date: d0.date,
      status: worst(day.map((d) => d.status)),
      uptime: day.reduce((sum, d) => sum + d.uptime, 0) / day.length,
      incidentIds: [...new Set(day.flatMap((d) => d.incidentIds))],
    };
  });
}

/** Mean availability across the period, 0..1. */
export function uptimeOf(days: DayRecord[]): number {
  if (days.length === 0) return 1;
  return days.reduce((sum, d) => sum + d.uptime, 0) / days.length;
}

/** Open, non-maintenance incidents and maintenance windows in progress at `asOf`. */
export function isActive(incident: Incident, asOf: string): boolean {
  const now = Date.parse(asOf);
  const started = Date.parse(incident.startedAt) <= now;
  const notEnded = !incident.resolvedAt || Date.parse(incident.resolvedAt) > now;
  return started && notEnded;
}

export function isUpcomingMaintenance(incident: Incident, asOf: string): boolean {
  return incident.impact === "maintenance" && Date.parse(incident.startedAt) > Date.parse(asOf);
}

/** Current state of one component in one region. */
export function currentStatus(componentId: string, region: RegionKey, incidents: Incident[], asOf: string): Status {
  return worst(incidents.filter((i) => isActive(i, asOf) && affects(i, componentId, region)).map((i) => i.impact));
}

/** Current state with console overrides applied: a manual status wins while it is set. */
export function effectiveStatus(
  componentId: string,
  region: RegionKey,
  incidents: Incident[],
  asOf: string,
  overrides: StatusOverride[] = [],
): Status {
  const o = overrides.find((x) => x.component === componentId && x.region === region);
  return o ? o.status : currentStatus(componentId, region, incidents, asOf);
}

/**
 * Turns manual non-operational statuses into impact windows so they colour
 * today's cell and count against today's uptime from the moment they were set.
 */
export function overrideWindows(overrides: StatusOverride[]): Incident[] {
  return overrides
    .filter((o) => o.status !== "operational")
    .map((o) => ({
      id: `override:${o.component}:${o.region}`,
      title: "",
      impact: o.status as Impact,
      regions: [o.region],
      components: [o.component],
      startedAt: o.since,
      updates: [],
      customerImpact: "",
    }));
}

/**
 * Current state of a component for a view. For a single region it is that
 * region's state. Across all regions a major outage in only some regions is
 * reported as a partial outage of the component.
 */
export function componentStatusForView(
  component: Component,
  view: View,
  incidents: Incident[],
  asOf: string,
  regions: RegionId[],
  overrides: StatusOverride[] = [],
): Status {
  const at = (r: RegionKey) => effectiveStatus(component.id, r, incidents, asOf, overrides);
  if (component.scope === "global") return at("global");
  if (view !== "all") return at(view);
  const perRegion = regions.map(at);
  const w = worst(perRegion);
  if (w === "major" && perRegion.some((s) => s !== "major")) return "partial";
  return w;
}

export function groupStatus(componentStatuses: Status[]): Status {
  return worst(componentStatuses);
}

/**
 * Which regions are at this status or worse right now. "Or worse" matters for
 * the all-regions view, where a one-region major outage rolls up to partial.
 */
export function regionsAt(
  status: Status,
  components: Component[],
  incidents: Incident[],
  asOf: string,
  regions: RegionId[],
  overrides: StatusOverride[] = [],
): RegionKey[] {
  const out = new Set<RegionKey>();
  for (const c of components) {
    for (const r of regionKeysFor(c, regions)) {
      if (STATUS_RANK[effectiveStatus(c.id, r, incidents, asOf, overrides)] >= STATUS_RANK[status]) out.add(r);
    }
  }
  return [...out];
}

export interface Overall {
  status: Status;
  headline: string;
}

const HEADLINE: Record<Exclude<Status, "operational">, string> = {
  maintenance: "Scheduled maintenance in progress",
  degraded: "Degraded performance",
  partial: "Partial outage",
  major: "Major outage",
};

/**
 * The one-line state at the top of the page. Names the affected regions so a
 * customer pinned to another region can see at a glance that they are fine.
 */
export function overallStatus(componentStatuses: Status[], affectedRegions: RegionKey[], regionLabel: (r: RegionKey) => string): Overall {
  const status = worst(componentStatuses);
  if (status === "operational") return { status, headline: "All systems operational" };
  const named = affectedRegions.filter((r) => r !== "global").map(regionLabel);
  const where = named.length ? ` in ${joinList(named)}` : "";
  return { status, headline: HEADLINE[status] + where };
}

export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "99.982%" style, never rounding a dip up to 100%. */
export function formatUptime(u: number): string {
  if (u >= 1) return "100%";
  const floored = Math.floor(u * 100_000) / 1000;
  return `${floored.toFixed(3)}%`;
}
