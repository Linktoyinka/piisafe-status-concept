import { AS_OF, INCIDENTS } from "@/data/incidents";
import { REGIONS } from "@/data/regions";
import { STATUS_URL } from "./site";
import { buildView } from "./view";
import { isActive, isUpcomingMaintenance } from "./status";

/**
 * The machine-readable summary served at /api/status.json. Shape is stable
 * and flat so it is easy to poll from a SIEM, a runbook or `jq`.
 */
export function statusSummary() {
  const all = buildView("all");
  const regions = Object.fromEntries(
    REGIONS.map((r) => {
      const v = buildView(r.id);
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
  const brief = (i: (typeof INCIDENTS)[number]) => ({
    id: i.id,
    title: i.title,
    impact: i.impact,
    regions: i.regions,
    components: i.components,
    started_at: i.startedAt,
    ends_at: i.resolvedAt ?? null,
    latest_update: i.updates[0] ? { status: i.updates[0].status, at: i.updates[0].at, body: i.updates[0].body } : null,
    url: `${STATUS_URL}/incidents/${i.id}`,
  });
  return {
    page: { name: "PIIsafe status", url: STATUS_URL, updated_at: AS_OF, sample_data: true },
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
    incidents: INCIDENTS.filter((i) => isActive(i, AS_OF) && i.impact !== "maintenance").map(brief),
    scheduled_maintenance: INCIDENTS.filter((i) => isUpcomingMaintenance(i, AS_OF) || (isActive(i, AS_OF) && i.impact === "maintenance")).map(brief),
  };
}
