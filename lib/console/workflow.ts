import { COMPONENTS, componentById } from "@/data/components";
import { REGION_IDS, regionLabel } from "@/data/regions";
import { UPDATE_LABEL } from "@/lib/format";
import { STATUS_LABEL, effectiveStatus, joinList, regionKeysFor } from "@/lib/status";
import type { Overall } from "@/lib/status";
import type { Impact, Incident, RegionKey, Status, StatusOverride, UpdateStatus } from "@/lib/types";
import { buildView } from "@/lib/view";
import { appendAudit } from "./audit";
import { mergeIncidents } from "./merge";
import type { ConsoleState, Draft, Payload, PublishedLayer, Role } from "./types";

/* ------------------------------------------------------------------ errors */

export type WorkflowErrorCode = "forbidden" | "invalid" | "state" | "reason_required" | "not_found";

export class WorkflowError extends Error {
  constructor(
    public code: WorkflowErrorCode,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "WorkflowError";
  }
}

/* ------------------------------------------------------- incident stages */

/**
 * Allowed next stage for an update. Resolved and completed are terminal: a
 * regression after resolution is a new incident, so the old timeline stays
 * honest. Monitoring may step back to identified if a fix does not hold.
 */
export const STAGE_NEXT: Record<UpdateStatus, UpdateStatus[]> = {
  investigating: ["investigating", "identified", "monitoring", "resolved"],
  identified: ["identified", "monitoring", "resolved"],
  monitoring: ["monitoring", "identified", "resolved"],
  resolved: [],
  scheduled: ["scheduled", "in_progress", "completed"],
  in_progress: ["in_progress", "completed"],
  completed: [],
};

export function canTransition(from: UpdateStatus, to: UpdateStatus): boolean {
  return STAGE_NEXT[from].includes(to);
}

/** Where an incident stands now. Maintenance follows its window; incidents follow their latest update. */
export function currentStage(inc: Incident, asOf: string): UpdateStatus {
  const now = Date.parse(asOf);
  if (inc.impact === "maintenance") {
    if (inc.resolvedAt && Date.parse(inc.resolvedAt) <= now) return "completed";
    if (Date.parse(inc.startedAt) <= now) return "in_progress";
    return "scheduled";
  }
  if (inc.resolvedAt && Date.parse(inc.resolvedAt) <= now) return "resolved";
  return inc.updates[0]?.status ?? "investigating";
}

export function isClosed(inc: Incident, asOf: string): boolean {
  const s = currentStage(inc, asOf);
  return s === "resolved" || s === "completed";
}

/* -------------------------------------------------------------- scoping */

/** Regional components get the chosen regions; global components get "global". */
export function scopeRegions(regions: RegionKey[], components: string[]): RegionKey[] {
  const regional = regions.filter((r) => r !== "global");
  const hasGlobal = components.some((c) => componentById(c)?.scope === "global");
  const hasRegional = components.some((c) => componentById(c)?.scope === "regional");
  return [...(hasRegional ? regional : []), ...(hasGlobal ? (["global"] as RegionKey[]) : [])];
}

/** Every component and region cell an incident covers. */
export function cellsOf(inc: Pick<Incident, "regions" | "components">): { component: string; region: RegionKey }[] {
  const out: { component: string; region: RegionKey }[] = [];
  for (const c of inc.components) {
    const comp = componentById(c);
    if (!comp) continue;
    for (const r of inc.regions) {
      if ((comp.scope === "global") === (r === "global")) out.push({ component: c, region: r });
    }
  }
  return out;
}

/* ----------------------------------------------------------- validation */

const IMPACTS: Impact[] = ["degraded", "partial", "major", "maintenance"];
const STATUSES: Status[] = ["operational", "degraded", "partial", "major", "maintenance"];

export interface Ctx {
  seed: Incident[];
  asOf: string;
}

/** Field errors keyed by form field name. Empty means valid. */
export function validatePayload(p: Payload, published: PublishedLayer, ctx: Ctx): Record<string, string> {
  const e: Record<string, string> = {};
  const incidents = mergeIncidents(ctx.seed, published.incidents);
  const needsRegion = (components: string[], regions: RegionKey[]) =>
    components.some((c) => componentById(c)?.scope === "regional") && !regions.some((r) => r !== "global");
  switch (p.kind) {
    case "incident": {
      if (!p.title.trim()) e.title = "Give the incident a title customers will understand.";
      else if (p.title.length > 120) e.title = "Keep the title under 120 characters.";
      if (!["degraded", "partial", "major"].includes(p.impact)) e.impact = "Choose a severity.";
      if (p.components.length === 0) e.components = "Choose at least one affected component.";
      if (needsRegion(p.components, p.regions)) e.regions = "Choose at least one region for the regional components.";
      if (!["investigating", "identified", "monitoring"].includes(p.stage)) e.stage = "Choose a stage.";
      if (p.body.trim().length < 20) e.body = "Write at least a sentence for customers (20 characters or more).";
      break;
    }
    case "update": {
      const inc = incidents.find((i) => i.id === p.incidentId);
      if (!inc) {
        e.stage = "This incident no longer exists.";
        break;
      }
      const from = currentStage(inc, ctx.asOf);
      if (!canTransition(from, p.stage)) {
        e.stage = STAGE_NEXT[from].length
          ? `From ${UPDATE_LABEL[from]} you can post: ${STAGE_NEXT[from].map((s) => UPDATE_LABEL[s]).join(", ")}.`
          : `This ${inc.impact === "maintenance" ? "maintenance" : "incident"} is ${UPDATE_LABEL[from].toLowerCase()}. Open a new one instead.`;
      }
      if ((inc.impact === "maintenance") !== (p.impact === "maintenance") || !IMPACTS.includes(p.impact))
        e.impact = "Maintenance stays maintenance, and incidents cannot become maintenance.";
      if (p.body.trim().length < 10) e.body = "Write the update customers will read.";
      break;
    }
    case "report": {
      const inc = incidents.find((i) => i.id === p.incidentId);
      if (!inc || inc.impact === "maintenance" || currentStage(inc, ctx.asOf) !== "resolved")
        e.summary = "Post-incident reports go on resolved incidents.";
      if (!p.customerImpact.trim()) e.customerImpact = "Describe what customers saw.";
      if (!p.summary.trim()) e.summary ??= "Summarise what happened in a sentence or two.";
      if (!p.rootCause.trim()) e.rootCause = "Explain the root cause.";
      if (p.changes.filter((c) => c.trim()).length === 0) e.changes = "List at least one change, one per line.";
      break;
    }
    case "maintenance": {
      if (!p.title.trim()) e.title = "Give the maintenance a title.";
      if (p.components.length === 0) e.components = "Choose at least one component.";
      if (needsRegion(p.components, p.regions)) e.regions = "Choose at least one region for the regional components.";
      const s = Date.parse(p.startsAt);
      const end = Date.parse(p.endsAt);
      if (Number.isNaN(s)) e.startsAt = "Enter a start date and time.";
      else if (s <= Date.parse(ctx.asOf)) e.startsAt = "Start must be in the future.";
      if (Number.isNaN(end)) e.endsAt = "Enter an end date and time.";
      else if (!Number.isNaN(s) && end <= s) e.endsAt = "End must be after the start.";
      else if (!Number.isNaN(s) && end - s > 12 * 3_600_000) e.endsAt = "Keep a window to 12 hours or less; split longer work.";
      if (p.body.trim().length < 20) e.body = "Tell customers what will happen (20 characters or more).";
      break;
    }
    case "status": {
      if (p.changes.length === 0) e.components = "Choose at least one component and region.";
      else if (p.changes.some((c) => !STATUSES.includes(c.status))) e.status = "Choose a status.";
      else {
        const same = p.changes.every((c) => effectiveStatus(c.component, c.region, incidents, ctx.asOf, published.overrides) === c.status);
        if (same) e.status = "Those components already show this status. Nothing would change.";
      }
      break;
    }
  }
  return e;
}

/* -------------------------------------------------------------- applying */

function upsert(list: Incident[], inc: Incident): Incident[] {
  const i = list.findIndex((x) => x.id === inc.id);
  if (i === -1) return [...list, inc];
  const next = list.slice();
  next[i] = inc;
  return next;
}

/** Publishing an incident takes back manual statuses on the cells it covers: the latest published action wins. */
function clearOverrides(overrides: StatusOverride[], inc: Pick<Incident, "regions" | "components">): StatusOverride[] {
  const cells = cellsOf(inc);
  return overrides.filter((o) => !cells.some((c) => c.component === o.component && c.region === o.region));
}

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "incident"
  );
}

export interface Applied {
  published: PublishedLayer;
  incidentId?: string;
  before: Incident | null;
  after: Incident | null;
}

/** Pure: what the public layer looks like after this payload goes live at `now`. */
export function applyPayload(published: PublishedLayer, p: Payload, ctx: Ctx & { newId: string }): Applied {
  const now = ctx.asOf;
  const incidents = mergeIncidents(ctx.seed, published.incidents);
  switch (p.kind) {
    case "incident": {
      const inc: Incident = {
        id: ctx.newId,
        title: p.title.trim(),
        impact: p.impact,
        regions: scopeRegions(p.regions, p.components),
        components: p.components,
        startedAt: now,
        updates: [{ status: p.stage, at: now, body: p.body.trim() }],
        customerImpact: p.customerImpact.trim() || p.body.trim(),
      };
      return {
        published: { incidents: upsert(published.incidents, inc), overrides: clearOverrides(published.overrides, inc) },
        incidentId: inc.id,
        before: null,
        after: inc,
      };
    }
    case "update": {
      const before = incidents.find((i) => i.id === p.incidentId)!;
      const after: Incident = {
        ...before,
        impact: p.impact,
        updates: [{ status: p.stage, at: now, body: p.body.trim() }, ...before.updates],
      };
      if (p.stage === "resolved" || p.stage === "completed") after.resolvedAt = now;
      if (p.stage === "in_progress" && Date.parse(before.startedAt) > Date.parse(now)) after.startedAt = now;
      return {
        published: { incidents: upsert(published.incidents, after), overrides: clearOverrides(published.overrides, after) },
        incidentId: after.id,
        before,
        after,
      };
    }
    case "report": {
      const before = incidents.find((i) => i.id === p.incidentId)!;
      const after: Incident = {
        ...before,
        customerImpact: p.customerImpact.trim(),
        report: { summary: p.summary.trim(), rootCause: p.rootCause.trim(), changes: p.changes.map((c) => c.trim()).filter(Boolean) },
      };
      return { published: { ...published, incidents: upsert(published.incidents, after) }, incidentId: after.id, before, after };
    }
    case "maintenance": {
      const inc: Incident = {
        id: ctx.newId,
        title: p.title.trim(),
        impact: "maintenance",
        regions: scopeRegions(p.regions, p.components),
        components: p.components,
        startedAt: p.startsAt,
        resolvedAt: p.endsAt,
        updates: [{ status: "scheduled", at: now, body: p.body.trim() }],
        customerImpact: p.customerImpact.trim() || p.body.trim(),
      };
      return { published: { ...published, incidents: upsert(published.incidents, inc) }, incidentId: inc.id, before: null, after: inc };
    }
    case "status": {
      let overrides = published.overrides;
      for (const c of p.changes) {
        overrides = [
          ...overrides.filter((o) => !(o.component === c.component && o.region === c.region)),
          { component: c.component, region: c.region, status: c.status, since: now },
        ];
      }
      return { published: { ...published, overrides }, before: null, after: null };
    }
  }
}

/* ------------------------------------------------------------------ diff */

export interface CellChange {
  component: string;
  region: RegionKey;
  before: Status;
  after: Status;
}

export interface FieldChange {
  label: string;
  before: string | null;
  after: string | null;
  /** Multi-line prose rather than a short value. */
  long?: boolean;
}

export interface DraftDiff {
  headline: { before: Overall; after: Overall };
  cells: CellChange[];
  fields: FieldChange[];
  before: Incident | null;
  after: Incident | null;
  /** Live incidents and overrides once published, for previews. */
  nextIncidents: Incident[];
  nextOverrides: StatusOverride[];
  requiresReason: boolean;
}

const fmtUtc = (iso: string) => iso.slice(0, 16).replace("T", " ") + " UTC";
const names = (ids: string[]) => ids.map((c) => componentById(c)?.name ?? c).join(", ");
const where = (regions: RegionKey[]) => regions.map(regionLabel).join(", ");

/** Everything that changes on the public page if this draft is published at `asOf`. */
export function diffDraft(published: PublishedLayer, draft: Pick<Draft, "payload">, ctx: Ctx): DraftDiff {
  const p = draft.payload;
  const beforeIncidents = mergeIncidents(ctx.seed, published.incidents);
  const applied = applyPayload(published, p, { ...ctx, newId: "preview" });
  const afterIncidents = mergeIncidents(ctx.seed, applied.published.incidents);

  const cells: CellChange[] = [];
  for (const c of COMPONENTS) {
    for (const r of regionKeysFor(c, REGION_IDS)) {
      const b = effectiveStatus(c.id, r, beforeIncidents, ctx.asOf, published.overrides);
      const a = effectiveStatus(c.id, r, afterIncidents, ctx.asOf, applied.published.overrides);
      if (a !== b) cells.push({ component: c.id, region: r, before: b, after: a });
    }
  }

  const fields: FieldChange[] = [];
  const { before, after } = applied;
  switch (p.kind) {
    case "incident":
      fields.push(
        { label: "Title", before: null, after: after!.title },
        { label: "Severity", before: null, after: STATUS_LABEL[p.impact] },
        { label: "Affected", before: null, after: `${names(p.components)} in ${where(after!.regions)}` },
        { label: "Stage", before: null, after: UPDATE_LABEL[p.stage] },
        { label: "Message", before: null, after: p.body.trim(), long: true },
        { label: "Customer impact", before: null, after: after!.customerImpact, long: true },
      );
      break;
    case "update":
      fields.push({ label: "Stage", before: UPDATE_LABEL[currentStage(before!, ctx.asOf)], after: UPDATE_LABEL[p.stage] });
      if (before!.impact !== p.impact)
        fields.push({ label: "Severity", before: STATUS_LABEL[before!.impact], after: STATUS_LABEL[p.impact] });
      fields.push({ label: "New update", before: null, after: p.body.trim(), long: true });
      break;
    case "report":
      fields.push(
        { label: "Customer impact", before: before!.customerImpact, after: after!.customerImpact, long: true },
        { label: "Summary", before: before!.report?.summary ?? null, after: after!.report!.summary, long: true },
        { label: "Root cause", before: before!.report?.rootCause ?? null, after: after!.report!.rootCause, long: true },
        {
          label: "What we changed",
          before: before!.report ? before!.report.changes.join("\n") : null,
          after: after!.report!.changes.join("\n"),
          long: true,
        },
      );
      break;
    case "maintenance":
      fields.push(
        { label: "Title", before: null, after: after!.title },
        { label: "Window", before: null, after: `${fmtUtc(p.startsAt)} to ${fmtUtc(p.endsAt)}` },
        { label: "Affected", before: null, after: `${names(p.components)} in ${where(after!.regions)}` },
        { label: "Message", before: null, after: p.body.trim(), long: true },
      );
      break;
    case "status":
      if (p.note.trim()) fields.push({ label: "Internal note (audit log only)", before: null, after: p.note.trim(), long: true });
      break;
  }

  const view = (incs: Incident[], ov: StatusOverride[]) => buildView("all", incs, ctx.asOf, ov).overall;
  const impactNow = p.kind === "incident" ? p.impact : p.kind === "update" ? p.impact : null;
  const requiresReason =
    cells.some((c) => c.after === "major" && c.before !== "major") ||
    (impactNow === "major" && (p.kind === "incident" || before?.impact !== "major"));

  return {
    headline: { before: view(beforeIncidents, published.overrides), after: view(afterIncidents, applied.published.overrides) },
    cells,
    fields,
    before,
    after,
    nextIncidents: afterIncidents,
    nextOverrides: applied.published.overrides,
    requiresReason,
  };
}

/* ---------------------------------------------------------------- labels */

export const KIND_LABEL: Record<Payload["kind"], string> = {
  incident: "New incident",
  update: "Incident update",
  report: "Post-incident report",
  maintenance: "Maintenance",
  status: "Component status",
};

export function draftTitle(p: Payload, incidents: Incident[]): string {
  switch (p.kind) {
    case "incident":
    case "maintenance":
      return p.title.trim() || "Untitled";
    case "update": {
      const inc = incidents.find((i) => i.id === p.incidentId);
      return `${UPDATE_LABEL[p.stage]}: ${inc?.title ?? p.incidentId}`;
    }
    case "report": {
      const inc = incidents.find((i) => i.id === p.incidentId);
      return `Report: ${inc?.title ?? p.incidentId}`;
    }
    case "status": {
      const comps = [...new Set(p.changes.map((c) => c.component))];
      const regions = [...new Set(p.changes.map((c) => c.region))];
      const statuses = [...new Set(p.changes.map((c) => c.status))];
      const what = comps.length <= 2 ? joinList(comps.map((c) => componentById(c)?.name ?? c)) : `${comps.length} components`;
      const at = regions.length <= 2 ? joinList(regions.map(regionLabel)) : `${regions.length} regions`;
      return `${what} in ${at}: ${statuses.length === 1 && statuses[0] ? STATUS_LABEL[statuses[0]] : "mixed"}`;
    }
  }
}

export const ROLE_LABEL: Record<Role, string> = { editor: "Editor", approver: "Approver" };

/* --------------------------------------------------------------- reducer */

export type Action =
  | { type: "signIn"; role: Role }
  | { type: "save"; draftId?: string; payload: Payload; submit?: boolean }
  | { type: "submit"; draftId: string }
  | { type: "discard"; draftId: string }
  | { type: "return"; draftId: string; comment: string }
  | { type: "publish"; draftId: string; reason?: string; confirmed?: boolean }
  | { type: "reset"; clockStart: number; seedState: ConsoleState };

export interface Result {
  state: ConsoleState;
  draftId?: string;
  incidentId?: string;
}

function requireRole(state: ConsoleState, role: Role, message: string) {
  if (state.role !== role) throw new WorkflowError("forbidden", message);
}

function findDraft(state: ConsoleState, id: string): Draft {
  const d = state.drafts.find((x) => x.id === id);
  if (!d) throw new WorkflowError("not_found", "That draft does not exist.");
  return d;
}

function replaceDraft(drafts: Draft[], d: Draft): Draft[] {
  return drafts.map((x) => (x.id === d.id ? d : x));
}

export const MIN_REASON = 15;

/**
 * Every console action goes through here. It enforces the rules (who may do
 * what, in which state), applies the change and appends to the audit log.
 * `now` is the demo clock.
 */
export function reduce(state: ConsoleState, action: Action, now: string, seed: Incident[]): Result {
  const ctx: Ctx = { seed, asOf: now };
  const incidents = () => mergeIncidents(seed, state.published.incidents);
  const actor = state.role ?? "system";

  switch (action.type) {
    case "signIn": {
      return {
        state: {
          ...state,
          role: action.role,
          audit: appendAudit(state.audit, {
            at: now,
            actor: action.role,
            action: "session.signed_in",
            target: "console",
            summary: `Signed in as ${ROLE_LABEL[action.role]} (demo role switcher)`,
            before: state.role ? { role: state.role } : null,
            after: { role: action.role },
          }),
        },
      };
    }

    case "save": {
      requireRole(state, "editor", "Only Editors write drafts. Approvers review and publish them.");
      const errors = validatePayload(action.payload, state.published, ctx);
      if (Object.keys(errors).length) throw new WorkflowError("invalid", "Fix the highlighted fields.", errors);
      let audit = state.audit;
      let drafts: Draft[];
      let draft: Draft;
      if (action.draftId) {
        const prev = findDraft(state, action.draftId);
        if (prev.state !== "draft" && prev.state !== "returned")
          throw new WorkflowError("state", "Submitted and published drafts are locked.");
        draft = { ...prev, payload: action.payload, updatedAt: now, state: "draft" };
        drafts = replaceDraft(state.drafts, draft);
        audit = appendAudit(audit, {
          at: now,
          actor: "editor",
          action: "draft.edited",
          target: draft.id,
          summary: `Edited draft: ${draftTitle(action.payload, incidents())}`,
          before: prev.payload,
          after: action.payload,
        });
      } else {
        draft = {
          id: `DR-${state.nextId}`,
          payload: action.payload,
          state: "draft",
          createdBy: "editor",
          createdAt: now,
          updatedAt: now,
        };
        drafts = [draft, ...state.drafts];
        audit = appendAudit(audit, {
          at: now,
          actor: "editor",
          action: "draft.created",
          target: draft.id,
          summary: `${KIND_LABEL[action.payload.kind]} drafted: ${draftTitle(action.payload, incidents())}`,
          before: null,
          after: action.payload,
        });
      }
      let next: ConsoleState = { ...state, drafts, audit, nextId: action.draftId ? state.nextId : state.nextId + 1 };
      if (action.submit) next = reduce(next, { type: "submit", draftId: draft.id }, now, seed).state;
      return { state: next, draftId: draft.id };
    }

    case "submit": {
      requireRole(state, "editor", "Only Editors submit drafts.");
      const d = findDraft(state, action.draftId);
      if (d.state !== "draft" && d.state !== "returned") throw new WorkflowError("state", "Only drafts can be submitted.");
      const errors = validatePayload(d.payload, state.published, ctx);
      if (Object.keys(errors).length) throw new WorkflowError("invalid", Object.values(errors)[0] ?? "Fix the highlighted fields.", errors);
      const next: Draft = { ...d, state: "submitted", submittedAt: now };
      return {
        state: {
          ...state,
          drafts: replaceDraft(state.drafts, next),
          audit: appendAudit(state.audit, {
            at: now,
            actor: "editor",
            action: "draft.submitted",
            target: d.id,
            summary: `Submitted for approval: ${draftTitle(d.payload, incidents())}`,
            before: { state: d.state },
            after: { state: "submitted" },
          }),
        },
        draftId: d.id,
      };
    }

    case "discard": {
      requireRole(state, "editor", "Only Editors discard drafts.");
      const d = findDraft(state, action.draftId);
      if (d.state !== "draft" && d.state !== "returned")
        throw new WorkflowError("state", "Submitted and published drafts cannot be discarded.");
      return {
        state: {
          ...state,
          drafts: state.drafts.filter((x) => x.id !== d.id),
          audit: appendAudit(state.audit, {
            at: now,
            actor: "editor",
            action: "draft.discarded",
            target: d.id,
            summary: `Discarded draft: ${draftTitle(d.payload, incidents())}`,
            before: d.payload,
            after: null,
          }),
        },
      };
    }

    case "return": {
      requireRole(state, "approver", "Only Approvers send drafts back.");
      const d = findDraft(state, action.draftId);
      if (d.state !== "submitted") throw new WorkflowError("state", "Only submitted drafts can be sent back.");
      const comment = action.comment.trim();
      if (comment.length < 5)
        throw new WorkflowError("invalid", "Tell the editor what to change.", { comment: "Tell the editor what to change." });
      const next: Draft = { ...d, state: "returned", returnedComment: comment };
      return {
        state: {
          ...state,
          drafts: replaceDraft(state.drafts, next),
          audit: appendAudit(state.audit, {
            at: now,
            actor: "approver",
            action: "draft.returned",
            target: d.id,
            summary: `Sent back: ${draftTitle(d.payload, incidents())}`,
            before: { state: "submitted" },
            after: { state: "returned" },
            reason: comment,
          }),
        },
        draftId: d.id,
      };
    }

    case "publish": {
      requireRole(state, "approver", "Only an Approver can publish. Editors submit drafts for review.");
      const d = findDraft(state, action.draftId);
      if (d.state !== "submitted") throw new WorkflowError("state", "Only submitted drafts can be published.");
      const errors = validatePayload(d.payload, state.published, ctx);
      if (Object.keys(errors).length)
        throw new WorkflowError("invalid", `This draft no longer applies: ${Object.values(errors)[0]} Send it back to the editor.`, errors);
      const diff = diffDraft(state.published, d, ctx);
      const reason = action.reason?.trim() ?? "";
      if (diff.requiresReason) {
        const fields: Record<string, string> = {};
        if (reason.length < MIN_REASON) fields.reason = `State why this is a major outage (at least ${MIN_REASON} characters).`;
        if (!action.confirmed) fields.confirm = "Confirm that you have checked the reason and the affected regions.";
        if (Object.keys(fields).length)
          throw new WorkflowError("reason_required", "Publishing a major outage needs a stated reason.", fields);
      }
      const title = draftTitle(d.payload, incidents());
      const newId = d.payload.kind === "incident" || d.payload.kind === "maintenance" ? `${slugify(d.payload.title)}-${state.nextId}` : "";
      const applied = applyPayload(state.published, d.payload, { ...ctx, newId });

      let audit = appendAudit(state.audit, {
        at: now,
        actor: "approver",
        action: "draft.approved",
        target: d.id,
        summary: `Approved: ${title}`,
        before: { state: "submitted" },
        after: { state: "published" },
        reason: reason || null,
      });
      audit = appendAudit(audit, {
        at: now,
        actor: "approver",
        action: "page.published",
        target: applied.incidentId ?? d.id,
        summary: `Published to the public page: ${title}`,
        before: applied.before ?? (d.payload.kind === "status" ? { headline: diff.headline.before.headline } : null),
        after: applied.after ?? (d.payload.kind === "status" ? { headline: diff.headline.after.headline } : null),
        reason: reason || null,
      });
      for (const c of diff.cells) {
        audit = appendAudit(audit, {
          at: now,
          actor: "approver",
          action: "component.status_changed",
          target: `${c.component}/${c.region}`,
          summary: `${componentById(c.component)?.name ?? c.component}, ${regionLabel(c.region)}: ${STATUS_LABEL[c.before]} to ${STATUS_LABEL[c.after]}`,
          before: { status: c.before },
          after: { status: c.after },
          reason: reason || null,
        });
      }
      const next: Draft = {
        ...d,
        state: "published",
        publishedAt: now,
        publishReason: reason || undefined,
        incidentId: applied.incidentId,
      };
      return {
        state: {
          ...state,
          published: applied.published,
          drafts: replaceDraft(state.drafts, next),
          audit,
          nextId: newId ? state.nextId + 1 : state.nextId,
        },
        draftId: d.id,
        incidentId: applied.incidentId,
      };
    }

    case "reset": {
      const fresh = action.seedState;
      return {
        state: {
          ...fresh,
          role: state.role,
          audit: appendAudit(fresh.audit, {
            at: now,
            actor,
            action: "demo.reset",
            target: "console",
            summary: "Demo reset to the sample data",
          }),
        },
      };
    }
  }
}
