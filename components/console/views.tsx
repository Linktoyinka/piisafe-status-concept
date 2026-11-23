import Link from "next/link";
import { IncidentReport, IncidentTimeline } from "@/components/IncidentArticle";
import { IncidentBanner } from "@/components/IncidentBanner";
import { StatusIcon, StatusText } from "@/components/StatusMark";
import { COMPONENTS, GROUPS, componentById } from "@/data/components";
import { REGIONS, REGION_IDS, regionLabel } from "@/data/regions";
import { utcShort } from "@/lib/console/format";
import type { Draft, DraftState } from "@/lib/console/types";
import { KIND_LABEL, ROLE_LABEL, currentStage, draftTitle, type DraftDiff } from "@/lib/console/workflow";
import { UPDATE_LABEL } from "@/lib/format";
import { STATUS_LABEL, effectiveStatus, isActive, isUpcomingMaintenance } from "@/lib/status";
import type { Incident, Status, StatusOverride } from "@/lib/types";
import { buildView } from "@/lib/view";

/* ---------------------------------------------------------------- layout */

export function PageHead({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b border-border-soft pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink md:text-[30px]">{title}</h1>
        {children && <div className="mt-2 text-[15px] leading-relaxed text-body">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SectionHead({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-[18px] font-medium tracking-[-0.01em] text-ink">
        {title}
      </h2>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-border-soft py-4 text-sm text-muted">{children}</p>;
}

/* ------------------------------------------------------------ the matrix */

function Cell({ status, manual }: { status: Status; manual: boolean }) {
  const label = STATUS_LABEL[status] + (manual ? ", set manually" : "");
  return (
    <span className={`inline-flex items-center gap-1.5 s-${status}`} title={label}>
      <StatusIcon status={status} />
      <span aria-hidden="true" className="hidden text-[13px] xl:inline">
        {STATUS_LABEL[status]}
      </span>
      {manual && (
        <span aria-hidden="true" className="text-[12px] text-muted underline decoration-dotted underline-offset-2">
          M
        </span>
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Every component in every region, the way support sees it at 3 a.m. */
export function StatusMatrix({
  incidents,
  overrides,
  asOf,
  linkComponents,
}: {
  incidents: Incident[];
  overrides: StatusOverride[];
  asOf: string;
  linkComponents: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="ctable min-w-[20rem]">
        <caption className="sr-only">Current status of each component by region. M marks a status set manually.</caption>
        <thead>
          <tr>
            <th scope="col">Component</th>
            {REGIONS.map((r) => (
              <th key={r.id} scope="col" className="w-[3rem] xl:w-[11rem]">
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g) => (
            <MatrixGroup key={g.id} group={g} incidents={incidents} overrides={overrides} asOf={asOf} linkComponents={linkComponents} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatrixGroup({
  group,
  incidents,
  overrides,
  asOf,
  linkComponents,
}: {
  group: (typeof GROUPS)[number];
  incidents: Incident[];
  overrides: StatusOverride[];
  asOf: string;
  linkComponents: boolean;
}) {
  const comps = COMPONENTS.filter((c) => c.group === group.id);
  const manual = (c: string, r: string) => overrides.some((o) => o.component === c && o.region === r);
  return (
    <>
      <tr className="group-row">
        <th scope="colgroup" colSpan={6}>
          {group.name}
        </th>
      </tr>
      {comps.map((c) => (
        <tr key={c.id}>
          <th scope="row" className="font-normal text-ink">
            {linkComponents ? (
              <Link prefetch={false} href={`/console/status?component=${c.id}`} className="hover:underline hover:underline-offset-2">
                {c.name}
              </Link>
            ) : (
              c.name
            )}
          </th>
          {c.scope === "global" ? (
            <td colSpan={5}>
              <span className="inline-flex flex-wrap items-center gap-x-2">
                <Cell status={effectiveStatus(c.id, "global", incidents, asOf, overrides)} manual={manual(c.id, "global")} />
                <span className="text-[13px] text-muted">Global, all regions</span>
              </span>
            </td>
          ) : (
            REGION_IDS.map((r) => (
              <td key={r}>
                <Cell status={effectiveStatus(c.id, r, incidents, asOf, overrides)} manual={manual(c.id, r)} />
              </td>
            ))
          )}
        </tr>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------- tables */

const STATE_LABEL: Record<DraftState, string> = {
  draft: "Draft",
  submitted: "Awaiting approval",
  returned: "Sent back",
  published: "Published",
};

export function DraftTable({
  drafts,
  incidents,
  caption,
  showReturned = false,
}: {
  drafts: Draft[];
  incidents: Incident[];
  caption: string;
  showReturned?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="ctable">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Draft</th>
            <th scope="col" className="hidden sm:table-cell">
              Type
            </th>
            <th scope="col">State</th>
            <th scope="col" className="hidden md:table-cell">
              Updated
            </th>
          </tr>
        </thead>
        <tbody>
          {drafts.map((d) => (
            <tr key={d.id}>
              <td>
                <Link prefetch={false} href={`/console/drafts/${d.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                  {draftTitle(d.payload, incidents)}
                </Link>
                <span className="ml-2 font-mono text-[12px] text-muted">{d.id}</span>
                {showReturned && d.state === "returned" && d.returnedComment && (
                  <p className="mt-1 text-[13px] text-body">
                    <span className="text-muted">Approver: </span>
                    {d.returnedComment}
                  </p>
                )}
              </td>
              <td className="hidden text-body sm:table-cell">{KIND_LABEL[d.payload.kind]}</td>
              <td className="text-body">{STATE_LABEL[d.state]}</td>
              <td className="hidden font-mono text-[13px] text-muted md:table-cell">
                {utcShort(d.publishedAt ?? d.submittedAt ?? d.updatedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function IncidentTable({ incidents, asOf, caption }: { incidents: Incident[]; asOf: string; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="ctable">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Incident</th>
            <th scope="col">Severity</th>
            <th scope="col" className="hidden sm:table-cell">
              Stage
            </th>
            <th scope="col" className="hidden md:table-cell">
              Regions
            </th>
            <th scope="col" className="hidden lg:table-cell">
              Last update
            </th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <tr key={i.id}>
              <td>
                <Link
                  prefetch={false}
                  href={`/console/incidents/${i.id}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {i.title}
                </Link>
              </td>
              <td>
                <StatusText status={i.impact} className="whitespace-nowrap" />
              </td>
              <td className="hidden text-body sm:table-cell">{UPDATE_LABEL[currentStage(i, asOf)]}</td>
              <td className="hidden text-body md:table-cell">{i.regions.map(regionLabel).join(", ")}</td>
              <td className="hidden font-mono text-[13px] text-muted lg:table-cell">{i.updates[0] ? utcShort(i.updates[0].at) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MaintenanceTable({ items, asOf, caption }: { items: Incident[]; asOf: string; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="ctable">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Maintenance</th>
            <th scope="col">Window (UTC)</th>
            <th scope="col" className="hidden sm:table-cell">
              Stage
            </th>
            <th scope="col" className="hidden md:table-cell">
              Regions
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>
                <Link
                  prefetch={false}
                  href={`/console/incidents/${i.id}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {i.title}
                </Link>
              </td>
              <td className="font-mono text-[13px] text-body">
                {utcShort(i.startedAt).replace(" UTC", "")} to {i.resolvedAt ? i.resolvedAt.slice(11, 16) : "open"}
              </td>
              <td className="hidden text-body sm:table-cell">{UPDATE_LABEL[currentStage(i, asOf)]}</td>
              <td className="hidden text-body md:table-cell">{i.regions.map(regionLabel).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ diff */

function Headline({ status, text }: { status: Status; text: string }) {
  return (
    <span className="inline-flex items-start gap-2">
      <StatusIcon status={status} size={18} className="mt-[1px]" />
      <span className="text-[15px] font-medium text-ink">{text}</span>
    </span>
  );
}

/** What changes on the public page if this draft is published. */
export function DiffView({ diff }: { diff: DraftDiff }) {
  const sameHeadline = diff.headline.before.headline === diff.headline.after.headline;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section aria-labelledby="d-headline">
        <SectionHead id="d-headline" title="Public page headline" />
        <dl className="mt-3 grid gap-2 border-t border-border-soft pt-3 text-sm sm:grid-cols-[6rem_1fr]">
          <dt className="text-muted">Now</dt>
          <dd>
            <Headline status={diff.headline.before.status} text={diff.headline.before.headline} />
          </dd>
          <dt className="text-muted">After</dt>
          <dd>
            {sameHeadline ? (
              <span className="text-muted">No change</span>
            ) : (
              <Headline status={diff.headline.after.status} text={diff.headline.after.headline} />
            )}
          </dd>
        </dl>
      </section>

      <section aria-labelledby="d-cells">
        <SectionHead id="d-cells" title="Component status">
          {diff.cells.length === 0 ? "No change" : `${diff.cells.length} ${diff.cells.length === 1 ? "change" : "changes"}`}
        </SectionHead>
        {diff.cells.length > 0 && (
          <div className="mt-2 overflow-x-auto">
            <table className="ctable">
              <caption className="sr-only">Component status before and after publishing</caption>
              <thead>
                <tr>
                  <th scope="col">Component</th>
                  <th scope="col">Region</th>
                  <th scope="col">Now</th>
                  <th scope="col">After</th>
                </tr>
              </thead>
              <tbody>
                {diff.cells.map((c) => (
                  <tr key={`${c.component}/${c.region}`}>
                    <th scope="row" className="font-normal text-ink">
                      {componentById(c.component)?.name}
                    </th>
                    <td className="text-body">{regionLabel(c.region)}</td>
                    <td>
                      <StatusText status={c.before} />
                    </td>
                    <td>
                      <StatusText status={c.after} className="font-medium" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {diff.fields.length > 0 && (
        <section aria-labelledby="d-text">
          <SectionHead id="d-text" title={diff.before ? "Incident text" : "New text on the public page"} />
          <dl className="mt-2">
            {diff.fields.map((f) => (
              <div
                key={f.label}
                className="grid grid-cols-[minmax(0,1fr)] gap-1 border-t border-border-soft py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4"
              >
                <dt className="text-sm text-muted">{f.label}</dt>
                <dd className="min-w-0 break-words text-[15px] leading-relaxed">
                  {f.before !== null && f.before !== f.after && (
                    <p className={f.long ? "mb-2 whitespace-pre-line" : "mb-1"}>
                      <span className="sr-only">Removed: </span>
                      <del className="d-del">{f.before}</del>
                    </p>
                  )}
                  {f.before === f.after ? (
                    <p className="whitespace-pre-line text-body">{f.after}</p>
                  ) : (
                    <p className={f.long ? "whitespace-pre-line" : ""}>
                      <span className="sr-only">Added: </span>
                      <ins className="d-ins">{f.after}</ins>
                    </p>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- preview */

/**
 * The public page as customers will see it once published, built from the
 * same components the public site uses. Inert, so its links are not tab stops.
 */
export function PublicPreview({
  incidents,
  overrides,
  asOf,
  focus,
  report = false,
}: {
  incidents: Incident[];
  overrides: StatusOverride[];
  asOf: string;
  focus: Incident | null;
  report?: boolean;
}) {
  const overall = buildView("all", incidents, asOf, overrides).overall;
  const showBanner = focus && (isActive(focus, asOf) || isUpcomingMaintenance(focus, asOf));
  return (
    <div className="preview-frame" inert>
      <div className="page-hero px-5 py-6 text-center">
        <p className="relative z-[1] text-[13px] text-muted">PIIsafe status, all regions</p>
        <p className="relative z-[1] mt-2 flex items-center justify-center gap-2 text-[22px] font-medium leading-tight tracking-[-0.02em] text-ink">
          <StatusIcon status={overall.status} size={22} />
          <span>{overall.headline}</span>
        </p>
      </div>
      <div className="grid gap-4 p-4">
        {focus && showBanner && (
          <IncidentBanner incident={focus} kind={isUpcomingMaintenance(focus, asOf) ? "upcoming" : "active"} base="/console/preview" />
        )}
        {focus && !showBanner && !report && (
          <div className="panel p-5">
            <p className="mb-4 text-sm text-muted">
              Resolved incidents leave the top of the page. The timeline on the incident page will read:
            </p>
            <IncidentTimeline updates={focus.updates} />
          </div>
        )}
        {focus && report && focus.report && (
          <div className="panel p-5">
            <h3 className="text-[17px] font-medium text-ink">Customer impact</h3>
            <p className="mt-2 mb-6 text-[15px] leading-relaxed text-body">{focus.customerImpact}</p>
            <h3 className="mb-2 text-[17px] font-medium text-ink">Post-incident report</h3>
            <IncidentReport report={focus.report} />
          </div>
        )}
        {!focus && <p className="px-1 text-sm text-muted">Status changes show in the components list and today&apos;s uptime bar.</p>}
      </div>
    </div>
  );
}

export function draftMeta(d: Draft) {
  const by = ROLE_LABEL[d.createdBy];
  if (d.state === "published") return `Published ${utcShort(d.publishedAt!)}`;
  if (d.state === "submitted") return `Submitted by ${by} ${utcShort(d.submittedAt!)}`;
  if (d.state === "returned") return `Sent back to ${by}`;
  return `Draft by ${by}, saved ${utcShort(d.updatedAt)}`;
}
