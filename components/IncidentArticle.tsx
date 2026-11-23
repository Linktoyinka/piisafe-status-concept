import Link from "next/link";
import { componentById } from "@/data/components";
import { REGIONS } from "@/data/regions";
import { UPDATE_LABEL, duration } from "@/lib/format";
import { STATUS_LABEL, isActive, isUpcomingMaintenance } from "@/lib/status";
import type { Incident, IncidentUpdate } from "@/lib/types";
import { LocalTime } from "./LocalTime";
import { StatusIcon } from "./StatusMark";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = title.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <section aria-labelledby={id} className="border-t border-border-soft py-8 md:grid md:grid-cols-[12rem_1fr] md:gap-10">
      <h2 id={id} className="text-[17px] font-medium text-ink">
        {title}
      </h2>
      <div className="mt-3 min-w-0 md:mt-0">{children}</div>
    </section>
  );
}

/**
 * The public incident write-up. Rendered from the seeded data on the public
 * site, and from a visitor's sandbox in the console preview.
 */
export function IncidentArticle({ inc, asOf, backHref = "/history" }: { inc: Incident; asOf: string; backHref?: string }) {
  const open = isActive(inc, asOf);
  const upcoming = isUpcomingMaintenance(inc, asOf);
  const isMaint = inc.impact === "maintenance";
  const regional = inc.regions.filter((r) => r !== "global");
  const affected = inc.components.map((c) => componentById(c)!);

  let state: string;
  if (upcoming) state = "Scheduled";
  else if (open) state = isMaint ? "In progress" : UPDATE_LABEL[inc.updates[0]?.status ?? "investigating"];
  else state = isMaint ? "Completed" : "Resolved";

  return (
    <article>
      <header className="page-hero py-10 md:py-14">
        <div className="relative z-[1] mx-auto w-[min(100%-2.5rem,52rem)]">
          <Link prefetch={false} href={backHref} className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted hover:text-ink">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            Incident history
          </Link>
          <h1 className="mt-3 text-[30px] font-medium leading-[1.15] tracking-[-0.03em] text-ink md:text-[40px] md:leading-[48px]">
            {inc.title}
          </h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-body">
            <span className={`inline-flex items-center gap-1.5 s-${inc.impact}`}>
              <StatusIcon status={inc.impact} />
              {STATUS_LABEL[inc.impact]}
            </span>
            <span className="text-faint" aria-hidden="true">
              /
            </span>
            <span>{state}</span>
            <span className="text-faint" aria-hidden="true">
              /
            </span>
            <span>
              {inc.resolvedAt && !open ? (
                <>
                  {upcoming ? "Planned for " : "Lasted "}
                  {duration(inc.startedAt, inc.resolvedAt)}
                </>
              ) : (
                <>Open for {duration(inc.startedAt, asOf)}</>
              )}
            </span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {upcoming ? "Starts" : "Started"} <LocalTime iso={inc.startedAt} />
            {inc.resolvedAt && (
              <>
                , {upcoming ? "ends" : isMaint ? "completed" : "resolved"} <LocalTime iso={inc.resolvedAt} />
              </>
            )}
          </p>
        </div>
      </header>

      <div className="mx-auto w-[min(100%-2.5rem,52rem)] py-6 md:py-10">
        <Section title="Customer impact">
          <p className="text-[15px] leading-relaxed text-body">{inc.customerImpact}</p>
        </Section>

        <Section title="Affected">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[20rem] border-collapse text-sm">
              <caption className="sr-only">Affected components by region</caption>
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="py-2 pr-4 font-normal">
                    Component
                  </th>
                  {inc.regions.includes("global") ? (
                    <th scope="col" className="py-2 font-normal">
                      Scope
                    </th>
                  ) : (
                    REGIONS.map((r) => (
                      <th key={r.id} scope="col" className="px-2 py-2 text-center font-normal">
                        {r.label}
                      </th>
                    ))
                  )}
                </tr>
              </thead>
              <tbody>
                {affected.map((c) => (
                  <tr key={c.id} className="border-t border-border-soft">
                    <th scope="row" className="py-3 pr-4 text-left font-medium text-ink">
                      {c.name}
                    </th>
                    {inc.regions.includes("global") ? (
                      <td className={`py-3 s-${inc.impact}`}>All customers</td>
                    ) : (
                      REGIONS.map((r) => {
                        const hit = regional.includes(r.id);
                        return (
                          <td key={r.id} className="px-2 py-3 text-center">
                            {hit ? (
                              <span className={`inline-flex s-${inc.impact}`} title={STATUS_LABEL[inc.impact]}>
                                <StatusIcon status={inc.impact} />
                                <span className="sr-only">{STATUS_LABEL[inc.impact]}</span>
                              </span>
                            ) : (
                              <span className="text-faint" title="Not affected">
                                <span aria-hidden="true">&ndash;</span>
                                <span className="sr-only">Not affected</span>
                              </span>
                            )}
                          </td>
                        );
                      })
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {regional.length > 0 && regional.length < REGIONS.length && (
            <p className="mt-3 text-sm text-muted">
              Vaults in{" "}
              {REGIONS.filter((r) => !regional.includes(r.id))
                .map((r) => r.label)
                .join(", ")}{" "}
              were not affected.
            </p>
          )}
        </Section>

        <Section title="Timeline">
          <IncidentTimeline updates={inc.updates} />
        </Section>

        {inc.report && (
          <Section title="Post-incident report">
            <IncidentReport report={inc.report} />
          </Section>
        )}

        <div className="border-t border-border-soft pt-8 text-sm text-muted">
          Reference <span className="font-mono text-body">{inc.id}</span>
          <span className="text-faint"> / </span>
          <Link prefetch={false} href="/subscribe" className="text-ink underline underline-offset-2">
            Get updates like this
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Oldest first, the way customers read a timeline. */
export function IncidentTimeline({ updates }: { updates: IncidentUpdate[] }) {
  const timeline = [...updates].reverse();
  return (
    <ol className="relative">
      {timeline.map((u, idx) => (
        <li key={u.at} className="relative pb-7 pl-6 last:pb-0">
          {idx < timeline.length - 1 && <span aria-hidden="true" className="absolute left-[5px] top-3 h-full w-px bg-border" />}
          <span
            aria-hidden="true"
            className={`absolute left-0 top-[7px] size-[11px] rounded-full border-2 ${
              idx === timeline.length - 1 ? "border-[var(--btn)] bg-[var(--btn)]" : "border-border bg-card"
            }`}
          />
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h3 className="text-[15px] font-medium text-ink">{UPDATE_LABEL[u.status]}</h3>
            <LocalTime iso={u.at} className="font-mono text-xs text-muted" />
          </div>
          <p className="mt-1.5 text-[15px] leading-relaxed text-body">{u.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function IncidentReport({ report }: { report: NonNullable<Incident["report"]> }) {
  return (
    <>
      <p className="text-[15px] leading-relaxed text-ink">{report.summary}</p>
      <h3 className="mt-6 text-[15px] font-medium text-ink">Root cause</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-body">{report.rootCause}</p>
      <h3 className="mt-6 text-[15px] font-medium text-ink">What we changed</h3>
      <ul className="mt-2 grid gap-2">
        {report.changes.map((c) => (
          <li key={c} className="flex gap-3 text-[15px] leading-relaxed text-body">
            <svg
              className="mt-[5px] shrink-0 text-muted"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>{c}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-muted">
        Questions about this report:{" "}
        <a className="text-ink underline underline-offset-2" href="mailto:security@piisafe.io">
          security@piisafe.io
        </a>
      </p>
    </>
  );
}
