import { COMPONENTS, GROUPS } from "@/data/components";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { REGION_IDS, regionLabel } from "@/data/regions";
import {
  componentDays,
  componentStatusForView,
  groupStatus,
  isActive,
  isUpcomingMaintenance,
  mergeDays,
  overallStatus,
  overrideWindows,
  regionKeysFor,
  regionsAt,
  uptimeOf,
  worst,
  type Overall,
} from "./status";
import type { Component, ComponentGroup, DayRecord, Incident, RegionId, Status, StatusOverride, View } from "./types";

export interface ComponentView {
  component: Component;
  status: Status;
  days: DayRecord[];
  uptime: number;
}

export interface GroupView {
  group: ComponentGroup;
  status: Status;
  components: ComponentView[];
}

export interface StatusView {
  view: View;
  overall: Overall;
  groups: GroupView[];
  active: Incident[];
  upcoming: Incident[];
  asOf: string;
}

function regionsFor(view: View): RegionId[] {
  return view === "all" ? REGION_IDS : [view];
}

function touchesView(incident: Incident, view: View): boolean {
  if (view === "all") return true;
  return incident.regions.includes(view) || incident.regions.includes("global");
}

/**
 * The page model for one region or all regions. `overrides` are manual
 * statuses published from the console; with none, this is the seeded page.
 */
export function buildView(view: View, incidents = INCIDENTS, asOf = AS_OF, overrides: StatusOverride[] = []): StatusView {
  const regions = regionsFor(view);
  const windows = overrideWindows(overrides);
  const forDays = windows.length ? [...incidents, ...windows] : incidents;
  const groups: GroupView[] = GROUPS.map((group) => {
    const components = COMPONENTS.filter((c) => c.group === group.id).map((component) => {
      const keys = regionKeysFor(component, regions);
      let days = mergeDays(keys.map((k) => componentDays(component.id, k, forDays, asOf)));
      if (windows.length) days = days.map((d) => ({ ...d, incidentIds: d.incidentIds.filter((id) => !id.startsWith("override:")) }));
      return {
        component,
        status: componentStatusForView(component, view, incidents, asOf, regions, overrides),
        days,
        uptime: uptimeOf(days),
      };
    });
    return { group, status: groupStatus(components.map((c) => c.status)), components };
  });
  const statuses = groups.map((g) => g.status);
  const top = worst(statuses);
  const affected = regionsAt(
    top,
    COMPONENTS,
    incidents.filter((i) => touchesView(i, view)),
    asOf,
    regions,
    overrides,
  );
  return {
    view,
    overall: overallStatus(statuses, affected, regionLabel),
    groups,
    active: incidents.filter((i) => isActive(i, asOf) && touchesView(i, view)),
    upcoming: incidents.filter((i) => isUpcomingMaintenance(i, asOf) && touchesView(i, view)),
    asOf,
  };
}
