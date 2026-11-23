import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftActions } from "@/components/console/forms";
import { DiffView, PageHead, PublicPreview, SectionHead, draftMeta } from "@/components/console/views";
import { INCIDENTS } from "@/data/incidents";
import { utcShort } from "@/lib/console/format";
import type { Draft } from "@/lib/console/types";
import { KIND_LABEL, ROLE_LABEL, diffDraft, draftTitle, validatePayload } from "@/lib/console/workflow";
import { getConsole } from "@/lib/server/console-data";

export const metadata = { title: "Review draft" };

function editHref(d: Draft): string {
  const p = d.payload;
  switch (p.kind) {
    case "incident":
      return `/console/incidents/new?draft=${d.id}`;
    case "update":
    case "report":
      return `/console/incidents/${p.incidentId}?draft=${d.id}`;
    case "maintenance":
      return `/console/maintenance/new?draft=${d.id}`;
    case "status":
      return `/console/status?draft=${d.id}`;
  }
}

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getConsole();
  if (!ctx) return null;
  const { id } = await params;
  const draft = ctx.state.drafts.find((d) => d.id === id);
  if (!draft) notFound();
  const { now, state, session, incidents } = ctx;
  const live = draft.state !== "published";
  const errors = live ? validatePayload(draft.payload, state.published, { seed: INCIDENTS, asOf: now }) : {};
  const stale = Object.values(errors);
  const diff = live && stale.length === 0 ? diffDraft(state.published, draft, { seed: INCIDENTS, asOf: now }) : null;
  const target = draft.incidentId ?? ("incidentId" in draft.payload ? draft.payload.incidentId : undefined);

  return (
    <>
      <PageHead title={draftTitle(draft.payload, incidents)}>
        <p className="text-sm text-muted">
          {KIND_LABEL[draft.payload.kind]} <span className="font-mono text-[12px]">{draft.id}</span>
          <span className="text-faint"> / </span>
          {draftMeta(draft)}
        </p>
      </PageHead>

      {draft.state === "returned" && draft.returnedComment && (
        <p className="mt-6 border-l-2 border-[var(--s-degraded)] bg-card px-4 py-3 text-[15px] text-body">
          <span className="font-medium text-ink">Approver: </span>
          {draft.returnedComment}
        </p>
      )}

      {draft.state === "published" && (
        <div className="mt-6 text-[15px] leading-relaxed text-body">
          <p>
            Published {utcShort(draft.publishedAt!)} by {ROLE_LABEL.approver}.
            {draft.publishReason && (
              <>
                {" "}
                Stated reason: <q className="text-ink">{draft.publishReason}</q>
              </>
            )}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5">
            {target && (
              <Link href={`/console/preview/incidents/${target}`} prefetch={false} className="btn-quiet">
                Incident on the public page preview
              </Link>
            )}
            <Link href="/console/preview" prefetch={false} className="btn-quiet">
              Public page preview
            </Link>
            <Link href="/console/audit" prefetch={false} className="btn-quiet">
              Audit log
            </Link>
          </p>
        </div>
      )}

      {stale.length > 0 && (
        <div role="alert" className="mt-6 border border-[var(--s-major)] bg-card px-4 py-3 text-[15px] text-ink">
          <p className="font-medium">This draft no longer applies to the public page as it is now.</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-body">
            {stale.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-body">{session.role === "approver" ? "Send it back to the editor." : "Edit it or discard it."}</p>
        </div>
      )}

      {/* Always mounted, so its confirmation (and focus) survives the refresh after publishing. */}
      <div className="mt-6">
        <DraftActions draft={draft} role={session.role} requiresReason={Boolean(diff?.requiresReason)} editHref={editHref(draft)} />
      </div>

      {diff && (
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <section aria-labelledby="changes" className="min-w-0">
            <h2 id="changes" className="sr-only">
              What changes on the public page
            </h2>
            <p className="mb-6 text-[15px] text-body">If this is published now ({utcShort(now)}), the public page changes like this:</p>
            <DiffView diff={diff} />
          </section>
          <aside aria-labelledby="preview-h" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
            <SectionHead id="preview-h" title="Preview" />
            <p className="mt-0.5 mb-3 text-[13px] text-muted">As customers will see it.</p>
            <PublicPreview
              incidents={diff.nextIncidents}
              overrides={diff.nextOverrides}
              asOf={now}
              focus={diff.after}
              report={draft.payload.kind === "report"}
            />
          </aside>
        </div>
      )}
    </>
  );
}
