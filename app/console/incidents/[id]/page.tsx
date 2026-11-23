import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportForm, UpdateForm } from "@/components/console/forms";
import { DraftTable, PageHead, SectionHead } from "@/components/console/views";
import { IncidentTimeline } from "@/components/IncidentArticle";
import { StatusText } from "@/components/StatusMark";
import { componentById } from "@/data/components";
import { regionLabel } from "@/data/regions";
import { utcShort } from "@/lib/console/format";
import { STAGE_NEXT, currentStage } from "@/lib/console/workflow";
import { UPDATE_LABEL, duration } from "@/lib/format";
import { getConsole } from "@/lib/server/console-data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getConsole();
  const { id } = await params;
  return { title: ctx?.incidents.find((i) => i.id === id)?.title ?? "Incident" };
}

export default async function ConsoleIncidentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { id } = await params;
  const q = await searchParams;
  const inc = ctx.incidents.find((i) => i.id === id);
  if (!inc) notFound();
  const { now, state, session } = ctx;
  const stage = currentStage(inc, now);
  const allowed = STAGE_NEXT[stage];
  const isMaint = inc.impact === "maintenance";
  const drafts = state.drafts.filter(
    (d) => (d.payload.kind === "update" || d.payload.kind === "report") && d.payload.incidentId === inc.id,
  );
  const editing = q.draft ? drafts.find((d) => d.id === q.draft && d.state !== "submitted" && d.state !== "published") : undefined;
  const end = inc.resolvedAt && Date.parse(inc.resolvedAt) <= Date.parse(now) ? inc.resolvedAt : null;

  return (
    <>
      <PageHead
        title={inc.title}
        actions={
          <Link href={`/console/preview/incidents/${inc.id}`} prefetch={false} className="btn-outline btn-sm">
            Public page preview
          </Link>
        }
      >
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <StatusText status={inc.impact} />
          <span className="text-faint" aria-hidden="true">
            /
          </span>
          <span>{UPDATE_LABEL[stage]}</span>
          <span className="text-faint" aria-hidden="true">
            /
          </span>
          <span>{inc.regions.map(regionLabel).join(", ")}</span>
          <span className="text-faint" aria-hidden="true">
            /
          </span>
          <span>{inc.components.map((c) => componentById(c)?.name ?? c).join(", ")}</span>
        </p>
        <p className="mt-1 text-sm text-muted">
          {isMaint ? "Window" : "Started"} <span className="font-mono">{utcShort(inc.startedAt)}</span>
          {isMaint && inc.resolvedAt && (
            <>
              {" "}
              to <span className="font-mono">{utcShort(inc.resolvedAt)}</span>
            </>
          )}
          {!isMaint && (end ? `, lasted ${duration(inc.startedAt, end)}` : `, open for ${duration(inc.startedAt, now)}`)}
          <span className="ml-2 font-mono text-[12px]">{inc.id}</span>
        </p>
      </PageHead>

      {drafts.length > 0 && (
        <section aria-labelledby="drafts" className="mt-8">
          <SectionHead id="drafts" title="Drafts for this incident" />
          <div className="mt-2">
            <DraftTable drafts={drafts} incidents={ctx.incidents} caption="Drafts for this incident" showReturned />
          </div>
        </section>
      )}

      {editing?.payload.kind === "report" || (!editing && stage === "resolved" && !isMaint) ? (
        <section aria-labelledby="report" className="mt-10">
          <SectionHead
            id="report"
            title={editing ? `Edit ${editing.id}` : inc.report ? "Revise the post-incident report" : "Post-incident report"}
          >
            Customer impact, root cause and what we changed.
          </SectionHead>
          <ReportForm incident={inc} published={state.published} now={now} role={session.role} draft={editing} />
        </section>
      ) : allowed.length > 0 ? (
        <section aria-labelledby="update" className="mt-10">
          <SectionHead id="update" title={editing ? `Edit ${editing.id}` : "Post an update"}>
            Now {UPDATE_LABEL[stage].toLowerCase()}
          </SectionHead>
          <UpdateForm incident={inc} published={state.published} now={now} role={session.role} allowed={allowed} draft={editing} />
        </section>
      ) : null}

      <section aria-labelledby="timeline" className="mt-12 max-w-[46rem]">
        <SectionHead id="timeline" title="Published timeline" />
        <div className="mt-4 border-t border-border-soft pt-5">
          <IncidentTimeline updates={inc.updates} />
        </div>
      </section>
    </>
  );
}
