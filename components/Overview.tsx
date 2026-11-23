import Link from "next/link";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { latencyFor } from "@/data/latency";
import { REGIONS, regionLabel } from "@/data/regions";
import { STATUS_URL } from "@/lib/site";
import { STATUS_LABEL } from "@/lib/status";
import type { Incident, StatusOverride, View } from "@/lib/types";
import { buildView } from "@/lib/view";
import { BarTooltips } from "./BarTooltips";
import { IncidentBanner } from "./IncidentBanner";
import { LatencyChart } from "./LatencyChart";
import { LocalTime } from "./LocalTime";
import { StatusIcon, StatusText } from "./StatusMark";
import { UptimeBar } from "./UptimeBar";

/** Where the page's state comes from: the seeded data, or the seed plus what the console published. */
export interface OverviewSource {
  incidents: Incident[];
  asOf: string;
  overrides: StatusOverride[];
  /** Incident titles for the bar tooltips. */
  titles: Record<string, string>;
  /** "" for the public site, "/console/preview" for a console sandbox preview. */
  base?: string;
  note?: string;
}

const SEED: OverviewSource = {
  incidents: INCIDENTS,
  asOf: AS_OF,
  overrides: [],
  titles: Object.fromEntries(INCIDENTS.map((i) => [i.id, i.title])),
};

function RegionSwitcher({ view, base }: { view: View; base: string }) {
  const items: { id: View; label: string; href: string }[] = [
    { id: "all", label: "All regions", href: base || "/" },
    ...REGIONS.map((r) => ({ id: r.id, label: r.label, href: `${base}/region/${r.id}` })),
  ];
  return (
    <nav aria-label="Region" className="seg">
      {items.map((i) => (
        <Link prefetch={false} key={i.id} href={i.href} scroll={false} aria-current={i.id === view ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Overview({ view, source = SEED }: { view: View; source?: OverviewSource }) {
  const build = (x: View) => buildView(x, source.incidents, source.asOf, source.overrides);
  const v = build(view);
  const base = source.base ?? "";
  const regionName = view === "all" ? null : REGIONS.find((r) => r.id === view)!;
  const latencyRegions = view === "all" ? REGIONS.map((r) => r.id) : [view];
  const sampleRegion = view === "all" ? "apac" : view;
  const sampleStatus = view === "all" ? build("apac").overall.status : v.overall.status;

  return (
    <>
      <section className="page-hero py-12 text-center md:py-16" aria-labelledby="overall">
        <div className="container-ms relative z-[1]">
          <p className="text-sm text-muted">
            {regionName ? `PIIsafe status for ${regionName.label} vaults` : "PIIsafe status, all regions"}
          </p>
          <h1
            id="overall"
            className="mx-auto mt-4 flex max-w-[44rem] items-center justify-center gap-3 text-[34px] font-medium leading-[1.15] tracking-[-0.03em] text-ink md:text-[45px] md:leading-[52px]"
          >
            <StatusIcon status={v.overall.status} size={34} className="hidden md:block" />
            <span>{v.overall.headline}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-[38rem] text-base leading-6 text-body">
            Tokenization, vaults, keys and audit streaming, checked from every region.
            <br /> Updated <LocalTime iso={v.asOf} />.
          </p>
          {source.note && <p className="mx-auto mt-2 max-w-[38rem] text-sm text-muted">{source.note}</p>}
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link prefetch={false} href="/subscribe" className="btn">
              Subscribe to updates
            </Link>
            <Link prefetch={false} href="/history" className="btn-outline">
              Incident history
            </Link>
          </div>
        </div>
      </section>

      <div className="container-ms py-10 md:py-14">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <RegionSwitcher view={view} base={base} />
          <p className="text-sm text-muted md:text-right">
            {view === "all" ? "Pick the region your vaults are pinned to." : `Showing ${regionName!.label} and global services only.`}
          </p>
        </div>

        {(v.active.length > 0 || v.upcoming.length > 0) && (
          <section aria-labelledby="now" className="mt-8">
            <h2 id="now" className="sr-only">
              Current incidents and maintenance
            </h2>
            <div className="grid gap-4">
              {v.active.map((i) => (
                <IncidentBanner key={i.id} incident={i} kind="active" base={base} />
              ))}
              {v.upcoming.map((i) => (
                <IncidentBanner key={i.id} incident={i} kind="upcoming" base={base} />
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="components" className="mt-12">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2
              id="components"
              className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[36px] md:leading-[45px]"
            >
              Components
            </h2>
            <p className="text-sm text-muted">
              {view === "all" ? "Each bar combines all five regions." : `${regionLabel(view)} region.`} One cell per day, UTC.
            </p>
          </div>
          <div className="mt-6 grid gap-4">
            {v.groups.map((g) => (
              <details key={g.group.id} className="group-panel panel" open>
                <summary className="flex min-h-14 items-center justify-between gap-4 px-5 py-4 md:px-6">
                  <span className="min-w-0">
                    <span className="block text-[17px] font-medium text-ink">{g.group.name}</span>
                    <span className="mt-0.5 block text-sm text-muted">{g.group.description}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="hidden sm:inline-flex">
                      <StatusText status={g.status} />
                    </span>
                    <span className="sm:hidden">
                      <StatusIcon status={g.status} size={18} />
                      <span className="sr-only">{STATUS_LABEL[g.status]}</span>
                    </span>
                    <span className="plus text-xl font-light leading-none text-faint" aria-hidden="true">
                      +
                    </span>
                  </span>
                </summary>
                <ul className="border-t border-border-soft">
                  {g.components.map((c) => (
                    <li key={c.component.id} className="border-t border-border-soft px-5 py-5 first:border-t-0 md:px-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h3 className="text-[15px] font-medium text-ink">
                          {c.component.name}
                          {c.component.scope === "global" && <span className="ml-2 text-sm font-normal text-muted">Global</span>}
                        </h3>
                        <StatusText status={c.status} />
                      </div>
                      <p className="mt-0.5 text-sm text-muted">{c.component.description}</p>
                      <UptimeBar name={c.component.name} days={c.days} uptime={c.uptime} />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          <BarTooltips titles={source.titles} base={base} />
        </section>

        <section aria-labelledby="latency" className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 id="latency" className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[36px] md:leading-[45px]">
              API latency
            </h2>
            <p className="flex items-center gap-4 text-sm text-muted">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-[2px] w-5 bg-[var(--chart-p95)]" /> p95
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block h-[2px] w-5 bg-[var(--chart-p50)]" /> p50
              </span>
              <span>Last 24 hours, measured at the edge</span>
            </p>
          </div>
          <div className="panel mt-6 divide-y divide-[var(--border-soft)]">
            {latencyRegions.map((r) => (
              <div key={r} className="grid gap-6 px-5 py-6 md:grid-cols-[8rem_1fr_1fr] md:gap-8 md:px-6">
                <h3 className="text-[15px] font-medium text-ink">{regionLabel(r)}</h3>
                <LatencyChart series={latencyFor(r, "tokenize")} height={view === "all" ? 72 : 140} />
                <LatencyChart series={latencyFor(r, "detokenize")} height={view === "all" ? 72 : 140} />
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="machine" className="mt-16 grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-start">
          <div>
            <h2 id="machine" className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[36px] md:leading-[45px]">
              Poll it from your monitoring
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-body">
              The same state as this page, as JSON, for your runbooks and vendor-risk tooling. Incidents are also published as an Atom feed
              per region.
            </p>
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <a
                href={base ? `${base}/status.json` : "/api/status.json"}
                className="inline-flex min-h-10 items-center font-medium text-ink underline underline-offset-4"
              >
                status.json
              </a>
              <a
                href={view === "all" ? "/feed/all.atom" : `/feed/${view}.atom`}
                className="inline-flex min-h-10 items-center font-medium text-ink underline underline-offset-4"
              >
                Atom feed{view === "all" ? "" : ` for ${regionLabel(view)}`}
              </a>
            </p>
          </div>
          {/* Scrolls sideways on narrow screens, so it is a labelled tab stop for keyboard users. */}
          <pre
            className="panel overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-body"
            role="region"
            aria-label="Example: read a region's status with curl and jq"
            tabIndex={0}
          >
            <code>
              <span className="text-muted">$</span> curl -s {STATUS_URL}/api/status.json \{"\n"}
              {"    "}| jq &apos;.regions.{sampleRegion}.status&apos;{"\n"}
              <span className="text-ink">&quot;{sampleStatus}&quot;</span>
            </code>
          </pre>
        </section>
      </div>
    </>
  );
}
