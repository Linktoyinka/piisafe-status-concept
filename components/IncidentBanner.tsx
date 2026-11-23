import Link from "next/link";
import { componentById } from "@/data/components";
import { regionLabel } from "@/data/regions";
import { UPDATE_LABEL } from "@/lib/format";
import { incidentHref } from "@/lib/links";
import { STATUS_LABEL, joinList } from "@/lib/status";
import type { Incident } from "@/lib/types";
import { LocalTime } from "./LocalTime";
import { StatusIcon } from "./StatusMark";

/** Open incident or upcoming maintenance, shown above the components. */
export function IncidentBanner({ incident, kind, base = "" }: { incident: Incident; kind: "active" | "upcoming"; base?: string }) {
  const latest = incident.updates[0];
  const link = incidentHref(incident.id, base);
  const where = joinList(incident.regions.map(regionLabel));
  const what = joinList(incident.components.map((c) => componentById(c)?.name ?? c));
  return (
    <article className="panel p-5 md:p-6" aria-labelledby={`banner-${incident.id}`}>
      <div className="flex items-start gap-3">
        <StatusIcon status={incident.impact} size={20} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 id={`banner-${incident.id}`} className="text-[17px] font-medium leading-snug text-ink">
            <Link prefetch={false} href={link} className="hover:underline hover:underline-offset-4">
              {incident.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-muted">
            {kind === "upcoming" ? (
              <>
                Scheduled for <LocalTime iso={incident.startedAt} /> to <LocalTime iso={incident.resolvedAt!} mode="time" />
              </>
            ) : (
              <>
                <span className={`s-${incident.impact}`}>{STATUS_LABEL[incident.impact]}</span> since <LocalTime iso={incident.startedAt} />
              </>
            )}
            <span className="text-faint"> / </span>
            {where}
            <span className="text-faint"> / </span>
            {what}
          </p>
          {latest && (
            <div className="mt-4 border-t border-border-soft pt-4 text-[15px] leading-relaxed text-body">
              <span className="font-medium text-ink">{UPDATE_LABEL[latest.status]}.</span> {latest.body}
              <div className="mt-2 text-xs text-muted">
                Posted <LocalTime iso={latest.at} />
              </div>
            </div>
          )}
          <Link
            href={link}
            className="mt-4 inline-flex min-h-10 items-center text-sm font-medium text-ink underline underline-offset-4 hover:no-underline"
          >
            {kind === "upcoming" ? "Maintenance details" : `Full timeline and impact`}
          </Link>
        </div>
      </div>
    </article>
  );
}
