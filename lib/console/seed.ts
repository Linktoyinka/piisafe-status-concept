import { componentById } from "@/data/components";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { regionLabel } from "@/data/regions";
import { UPDATE_LABEL } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/status";
import type { Incident } from "@/lib/types";
import { appendAudit, type AuditInput } from "./audit";
import { cellsOf } from "./workflow";
import type { AuditEntry, ConsoleState, Draft } from "./types";

const MIN = 60_000;
const shift = (iso: string, mins: number) => new Date(Date.parse(iso) + mins * MIN).toISOString().replace(".000Z", "Z");

/**
 * A believable trail for the last two weeks of sample incidents: each public
 * update was drafted by an Editor, submitted, approved and published.
 */
function seededTrail(incidents: Incident[]): AuditInput[] {
  const from = Date.parse(AS_OF) - 14 * 86_400_000;
  const picked = incidents
    .flatMap((inc) => [...inc.updates].reverse().map((u, idx) => ({ inc, u, idx })))
    .filter(({ u }) => Date.parse(u.at) >= from && Date.parse(u.at) <= Date.parse(AS_OF))
    .sort((a, b) => a.u.at.localeCompare(b.u.at));
  // Draft numbers run up to the pending draft below (DR-1040).
  const firstId = 1040 - picked.length;
  const out: AuditInput[] = [];
  picked.forEach(({ inc, u, idx }, n) => {
    const draftId = `DR-${firstId + n}`;
    const title = idx === 0 ? inc.title : `${UPDATE_LABEL[u.status]}: ${inc.title}`;
    const kind = idx === 0 ? (inc.impact === "maintenance" ? "Maintenance" : "New incident") : "Incident update";
    out.push(
      {
        at: shift(u.at, -6),
        actor: "editor",
        action: "draft.created",
        target: draftId,
        summary: `${kind} drafted: ${title}`,
        after: { stage: u.status, body: u.body },
      },
      {
        at: shift(u.at, -4),
        actor: "editor",
        action: "draft.submitted",
        target: draftId,
        summary: `Submitted for approval: ${title}`,
        before: { state: "draft" },
        after: { state: "submitted" },
      },
      {
        at: shift(u.at, -1),
        actor: "approver",
        action: "draft.approved",
        target: draftId,
        summary: `Approved: ${title}`,
        before: { state: "submitted" },
        after: { state: "published" },
      },
      {
        at: u.at,
        actor: "approver",
        action: "page.published",
        target: inc.id,
        summary: `Published to the public page: ${title}`,
        after: { stage: u.status, body: u.body },
      },
    );
    if (inc.impact === "maintenance") return;
    const first = idx === 0;
    const last = u.status === "resolved";
    if (!first && !last) return;
    for (const c of cellsOf(inc)) {
      const [b, a] = first ? ["operational", inc.impact] : [inc.impact, "operational"];
      out.push({
        at: u.at,
        actor: "approver",
        action: "component.status_changed",
        target: `${c.component}/${c.region}`,
        summary: `${componentById(c.component)?.name}, ${regionLabel(c.region)}: ${STATUS_LABEL[b as "operational"]} to ${STATUS_LABEL[a as "operational"]}`,
        before: { status: b },
        after: { status: a },
      });
    }
  });
  return out;
}

/** The resolve update for the open APAC incident, written and waiting for an approver. */
const PENDING: Draft = {
  id: "DR-1040",
  payload: {
    kind: "update",
    incidentId: "apac-siem-export-delay",
    stage: "resolved",
    impact: "degraded",
    body: "Delivery to Splunk and Datadog has been under 30 seconds since 13:24 UTC and the backlog is fully drained. No audit events were lost, and the source hash chain verified end to end. This incident is resolved.",
  },
  state: "submitted",
  createdBy: "editor",
  createdAt: "2026-11-23T13:34:00Z",
  updatedAt: "2026-11-23T13:34:00Z",
  submittedAt: "2026-11-23T13:36:00Z",
};

export function seedState(clockStart: number): ConsoleState {
  const pending: AuditInput[] = [
    {
      at: PENDING.createdAt,
      actor: "editor",
      action: "draft.created",
      target: PENDING.id,
      summary: "Incident update drafted: Resolved: Delayed audit export to Splunk and Datadog in APAC",
      after: PENDING.payload,
    },
    {
      at: PENDING.submittedAt!,
      actor: "editor",
      action: "draft.submitted",
      target: PENDING.id,
      summary: "Submitted for approval: Resolved: Delayed audit export to Splunk and Datadog in APAC",
      before: { state: "draft" },
      after: { state: "submitted" },
    },
  ];
  const trail = [...seededTrail(INCIDENTS), ...pending].sort((a, b) => a.at.localeCompare(b.at));
  let audit: readonly AuditEntry[] = [];
  for (const t of trail) audit = appendAudit(audit, t);
  return {
    version: 1,
    clockStart,
    role: null,
    drafts: [structuredClone(PENDING)],
    audit,
    published: { incidents: [], overrides: [] },
    nextId: 1041,
  };
}
