import { HistoryList, type HistoryItem } from "@/components/HistoryList";
import { COMPONENTS, GROUPS } from "@/data/components";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { REGIONS } from "@/data/regions";
import { incidentHref } from "@/lib/links";
import { isActive, isUpcomingMaintenance } from "@/lib/status";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Incident history" };

export default function HistoryPage() {
  const items: HistoryItem[] = INCIDENTS.map((i) => ({
    id: i.id,
    title: i.title,
    impact: i.impact,
    regions: i.regions,
    components: i.components,
    startedAt: i.startedAt,
    resolvedAt: i.resolvedAt,
    state: isUpcomingMaintenance(i, AS_OF) ? "upcoming" : isActive(i, AS_OF) ? "open" : "closed",
    hasReport: Boolean(i.report),
    summary: i.customerImpact.split(/(?<=\.)\s/)[0] ?? i.customerImpact,
    href: incidentHref(i.id),
  }));

  return (
    <>
      <section className="page-hero py-12 text-center md:py-16">
        <div className="container-ms relative z-[1]">
          <h1 className="mx-auto max-w-[40rem] text-[34px] font-medium leading-[1.15] tracking-[-0.03em] text-ink md:text-[45px] md:leading-[52px]">
            Incident history
          </h1>
          <p className="mx-auto mt-4 max-w-[38rem] text-base leading-6 text-body">
            Every incident and maintenance window, with the regions and components it touched. Outages get a written post-incident report.
          </p>
        </div>
      </section>
      <div className="container-ms py-10 md:py-14">
        <HistoryList
          items={items}
          regions={REGIONS.map((r) => ({ id: r.id, label: r.label }))}
          groups={GROUPS.map((g) => ({
            name: g.name,
            components: COMPONENTS.filter((c) => c.group === g.id).map((c) => ({ id: c.id, name: c.name })),
          }))}
        />
      </div>
    </>
  );
}
