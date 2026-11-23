import { AS_OF, INCIDENTS } from "@/data/incidents";
import { REGIONS } from "@/data/regions";
import { incidentHref } from "./links";
import { STATUS_URL } from "./site";
import { isActive, isUpcomingMaintenance } from "./status";
import { buildView } from "./view";
import type { Incident, StatusOverride } from "./types";

/**
 * The machine-readable summary served at /api/status.json. Shape is stable
 * and flat so it is easy to poll from a SIEM, a runbook or `jq`.
 */
export function statusSummary(
  incidents: Incident[] = INCIDENTS,
  asOf: string = AS_OF,
  overrides: StatusOverride[] = [],
  baseUrl: string = STATUS_URL,
) {
  const all = buildView("all", incidents, asOf, overrides);
  const regions = Object.fromEntries(
    REGIONS.map((r) => {
      const v = buildView(r.id, incidents, asOf, overrides);
      return [
        r.id,
        {
          name: r.label,
          status: v.overall.status,
          components: Object.fromEntries(
            v.groups.flatMap((g) =>
              g.components.map((c) => [c.component.id, { status: c.status, uptime_90d: Number((c.uptime * 100).toFixed(4)) }]),
            ),
          ),
        },
      ];
    }),
  );
  const brief = (i: Incident) => ({
    id: i.id,
    title: i.title,
    impact: i.impact,
    regions: i.regions,
    components: i.components,
    started_at: i.startedAt,
    ends_at: i.resolvedAt ?? null,
    latest_update: i.updates[0] ? { status: i.updates[0].status, at: i.updates[0].at, body: i.updates[0].body } : null,
    url: `${baseUrl}${incidentHref(i.id)}`,
  });
  return {
    page: { name: "PIIsafe status", url: baseUrl, updated_at: asOf, sample_data: true },
    status: { indicator: all.overall.status, description: all.overall.headline },
    groups: all.groups.map((g) => ({
      id: g.group.id,
      name: g.group.name,
      status: g.status,
      components: g.components.map((c) => ({
        id: c.component.id,
        name: c.component.name,
        scope: c.component.scope,
        status: c.status,
        uptime_90d: Number((c.uptime * 100).toFixed(4)),
      })),
    })),
    regions,
    incidents: incidents.filter((i) => isActive(i, asOf) && i.impact !== "maintenance").map(brief),
    scheduled_maintenance: incidents
      .filter((i) => isUpcomingMaintenance(i, asOf) || (isActive(i, asOf) && i.impact === "maintenance"))
      .map(brief),
  };
}
