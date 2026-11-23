"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { StatusIcon } from "@/components/StatusMark";
import { useClientValue } from "@/components/useClientValue";
import { COMPONENTS, GROUPS, componentById } from "@/data/components";
import { INCIDENTS } from "@/data/incidents";
import { REGIONS } from "@/data/regions";
import { fromInputUtc, localLong, toInputUtc } from "@/lib/console/format";
import type {
  Draft,
  IncidentImpact,
  MaintenancePayload,
  NewIncidentPayload,
  Payload,
  PublishedLayer,
  ReportPayload,
  Role,
  StatusChange,
  StatusPayload,
  UpdatePayload,
} from "@/lib/console/types";
import { MIN_REASON, diffDraft, type DraftDiff } from "@/lib/console/workflow";
import { UPDATE_LABEL, duration } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/status";
import type { Impact, Incident, RegionKey, Status, UpdateStatus } from "@/lib/types";
import { Dialog, ErrorSummary, FieldError, useDialog, useSubmitter } from "./client";
import { DiffView, PublicPreview } from "./views";

/* --------------------------------------------------------------- helpers */

const err = (fields: Record<string, string> | undefined, k: string) => fields?.[k];
const described = (k: string, error?: string, hint?: boolean) =>
  [hint ? `h-${k}` : "", error ? `e-${k}` : ""].filter(Boolean).join(" ") || undefined;

function usePreview(published: PublishedLayer, payload: Payload, now: string): DraftDiff | null {
  return useMemo(() => {
    try {
      return diffDraft(published, { payload }, { seed: INCIDENTS, asOf: now });
    } catch {
      return null;
    }
  }, [published, payload, now]);
}

function TextField({
  name,
  label,
  value,
  onChange,
  error,
  hint,
  multiline,
  rows,
  maxLength,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  multiline?: boolean;
  rows?: number;
  maxLength: number;
}) {
  const props = {
    id: `f-${name}`,
    name,
    value,
    maxLength,
    className: "field mt-1.5",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described(name, error, Boolean(hint)),
  };
  return (
    <div>
      <label htmlFor={`f-${name}`} className="text-sm font-medium text-ink">
        {label}
      </label>
      {hint && (
        <p id={`h-${name}`} className="mt-0.5 text-[13px] text-muted">
          {hint}
        </p>
      )}
      {multiline ? (
        <textarea {...props} rows={rows ?? 4} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...props} type="text" onChange={(e) => onChange(e.target.value)} />
      )}
      <FieldError id={`e-${name}`} error={error} />
    </div>
  );
}

function Choices<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  error,
  hint,
  columns = 1,
}: {
  name: string;
  legend: string;
  options: { value: T; label: React.ReactNode; note?: string }[];
  value: T;
  onChange: (v: T) => void;
  error?: string;
  hint?: string;
  columns?: number;
}) {
  return (
    <fieldset id={`f-${name}`} aria-describedby={described(name, error, Boolean(hint))} tabIndex={-1} className="outline-none">
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {hint && (
        <p id={`h-${name}`} className="mt-0.5 text-[13px] text-muted">
          {hint}
        </p>
      )}
      <div className={`mt-1 grid gap-x-6 ${columns === 2 ? "sm:grid-cols-2" : columns === 3 ? "sm:grid-cols-3" : ""}`}>
        {options.map((o) => (
          <label key={o.value} className="choice">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>
              <span className="block">{o.label}</span>
              {o.note && <span className="block text-[13px] text-muted">{o.note}</span>}
            </span>
          </label>
        ))}
      </div>
      <FieldError id={`e-${name}`} error={error} />
    </fieldset>
  );
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function RegionPicker({ value, onChange, error }: { value: RegionKey[]; onChange: (v: RegionKey[]) => void; error?: string }) {
  return (
    <fieldset id="f-regions" aria-describedby={described("regions", error, true)} tabIndex={-1} className="outline-none">
      <legend className="text-sm font-medium text-ink">Regions</legend>
      <p id="h-regions" className="mt-0.5 text-[13px] text-muted">
        Global components (SDKs, dashboard) apply everywhere and need no region.
      </p>
      <div className="mt-1 flex flex-wrap gap-x-6">
        {REGIONS.map((r) => (
          <label key={r.id} className="choice">
            <input
              type="checkbox"
              name="regions"
              value={r.id}
              checked={value.includes(r.id)}
              onChange={() => onChange(toggle(value, r.id))}
            />
            {r.label}
          </label>
        ))}
      </div>
      <FieldError id="e-regions" error={error} />
    </fieldset>
  );
}

function ComponentPicker({ value, onChange, error }: { value: string[]; onChange: (v: string[]) => void; error?: string }) {
  return (
    <fieldset id="f-components" aria-describedby={described("components", error)} tabIndex={-1} className="outline-none">
      <legend className="text-sm font-medium text-ink">Components</legend>
      <div className="mt-1 grid gap-x-8 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.id} className="py-1.5">
            <p className="text-[13px] text-muted" aria-hidden="true">
              {g.name}
            </p>
            {COMPONENTS.filter((c) => c.group === g.id).map((c) => (
              <label key={c.id} className="choice py-1.5">
                <input
                  type="checkbox"
                  name="components"
                  value={c.id}
                  checked={value.includes(c.id)}
                  onChange={() => onChange(toggle(value, c.id))}
                  aria-label={`${c.name}${c.scope === "global" ? ", global" : ""} (${g.name})`}
                />
                <span>
                  {c.name}
                  {c.scope === "global" && <span className="ml-1.5 text-[13px] text-muted">Global</span>}
                </span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <FieldError id="e-components" error={error} />
    </fieldset>
  );
}

function Layout({ form, preview }: { form: React.ReactNode; preview: React.ReactNode }) {
  return (
    <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="min-w-0">{form}</div>
      <aside aria-labelledby="preview-h" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
        <h2 id="preview-h" className="text-[15px] font-medium text-ink">
          Preview
        </h2>
        <p className="mt-0.5 mb-3 text-[13px] text-muted">
          As customers will see it once published, using the public page&apos;s own components.
        </p>
        {preview}
      </aside>
    </div>
  );
}

function Buttons({
  busy,
  onSave,
  cancelHref,
  submitLabel = "Submit for approval",
}: {
  busy: boolean;
  onSave: (submit: boolean) => void;
  cancelHref: string;
  submitLabel?: string;
}) {
  return (
    <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-border-soft pt-5">
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => onSave(true)}>
        {submitLabel}
      </button>
      <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={() => onSave(false)}>
        Save draft
      </button>
      <Link href={cancelHref} prefetch={false} className="btn-quiet">
        Cancel
      </Link>
      {busy && (
        <span role="status" className="text-sm text-muted">
          Saving
        </span>
      )}
    </div>
  );
}

function useSave(draft: Draft | undefined, payload: Payload) {
  const s = useSubmitter();
  const save = (submit: boolean) =>
    s.run({ type: "save", draftId: draft?.id, payload, submit }, (r) => {
      s.router.push(`/console/drafts/${r.draftId}`);
      s.router.refresh();
    });
  return { ...s, save };
}

function NotEditor({ role }: { role: Role }) {
  if (role === "editor") return null;
  return (
    <p className="mt-6 border-l-2 border-[var(--btn)] bg-card px-4 py-3 text-sm text-body">
      You are signed in as Approver. Approvers review and publish; drafts are written by Editors. You can fill this in to see the preview,
      but saving will be refused by the server. Switch to Editor in the header to save.
    </p>
  );
}

/* ---------------------------------------------------------- new incident */

const INCIDENT_LABELS: Record<string, string> = {
  title: "Title",
  impact: "Severity",
  regions: "Regions",
  components: "Components",
  stage: "Stage",
  body: "Message",
  customerImpact: "Customer impact",
};

export function IncidentForm({ published, now, role, draft }: { published: PublishedLayer; now: string; role: Role; draft?: Draft }) {
  const init = draft?.payload.kind === "incident" ? draft.payload : null;
  const [title, setTitle] = useState(init?.title ?? "");
  const [impact, setImpact] = useState<IncidentImpact>(init?.impact ?? "partial");
  const [regions, setRegions] = useState<RegionKey[]>(init?.regions ?? []);
  const [components, setComponents] = useState<string[]>(init?.components ?? []);
  const [stage, setStage] = useState<NewIncidentPayload["stage"]>(init?.stage ?? "investigating");
  const [body, setBody] = useState(init?.body ?? "");
  const [customerImpact, setCustomerImpact] = useState(init?.customerImpact ?? "");
  const payload: NewIncidentPayload = { kind: "incident", title, impact, regions, components, stage, body, customerImpact };
  const diff = usePreview(published, payload, now);
  const { busy, error, save } = useSave(draft, payload);
  const f = error?.fields;

  return (
    <>
      <NotEditor role={role} />
      <Layout
        form={
          <form onSubmit={(e) => e.preventDefault()} noValidate aria-label="New incident" className="grid gap-6">
            {error && <ErrorSummary message={error.message} fields={error.fields} labels={INCIDENT_LABELS} />}
            <TextField
              name="title"
              label="Title"
              hint="Plain words a customer would search for, e.g. 'Elevated detokenize errors in the EU region'."
              value={title}
              onChange={setTitle}
              error={err(f, "title")}
              maxLength={120}
            />
            <Choices<IncidentImpact>
              name="impact"
              legend="Severity"
              columns={3}
              value={impact}
              onChange={setImpact}
              error={err(f, "impact")}
              options={(["degraded", "partial", "major"] as const).map((s) => ({
                value: s,
                label: (
                  <span className={`inline-flex items-center gap-1.5 s-${s}`}>
                    <StatusIcon status={s} />
                    {STATUS_LABEL[s]}
                  </span>
                ),
                note: s === "major" ? "Needs an approver's stated reason" : undefined,
              }))}
            />
            <RegionPicker value={regions} onChange={setRegions} error={err(f, "regions")} />
            <ComponentPicker value={components} onChange={setComponents} error={err(f, "components")} />
            <Choices<NewIncidentPayload["stage"]>
              name="stage"
              legend="Stage"
              columns={3}
              value={stage}
              onChange={setStage}
              error={err(f, "stage")}
              options={(["investigating", "identified", "monitoring"] as const).map((s) => ({ value: s, label: UPDATE_LABEL[s] }))}
            />
            <TextField
              name="body"
              label="Message to customers"
              hint="What customers see, what still works, what we are doing. No internal names or ticket numbers."
              value={body}
              onChange={setBody}
              error={err(f, "body")}
              multiline
              rows={5}
              maxLength={2000}
            />
            <TextField
              name="customerImpact"
              label="Customer impact (optional)"
              hint="Shown on the incident page. Leave empty to reuse the message."
              value={customerImpact}
              onChange={setCustomerImpact}
              error={err(f, "customerImpact")}
              multiline
              rows={3}
              maxLength={2000}
            />
            <Buttons busy={busy} onSave={save} cancelHref="/console/incidents" />
          </form>
        }
        preview={
          diff && (
            <PublicPreview
              incidents={diff.nextIncidents}
              overrides={diff.nextOverrides}
              asOf={now}
              focus={components.length ? diff.after : null}
            />
          )
        }
      />
    </>
  );
}

/* --------------------------------------------------------------- updates */

const UPDATE_LABELS: Record<string, string> = { stage: "Stage", impact: "Severity", body: "Update" };

export function UpdateForm({
  incident,
  published,
  now,
  role,
  allowed,
  draft,
}: {
  incident: Incident;
  published: PublishedLayer;
  now: string;
  role: Role;
  allowed: UpdateStatus[];
  draft?: Draft;
}) {
  const init = draft?.payload.kind === "update" ? draft.payload : null;
  const isMaint = incident.impact === "maintenance";
  const [stage, setStage] = useState<UpdateStatus>(init?.stage ?? allowed.find((s) => s !== allowed[0]) ?? allowed[0] ?? "monitoring");
  const [impact, setImpact] = useState<Impact>(init?.impact ?? incident.impact);
  const [body, setBody] = useState(init?.body ?? "");
  const payload: UpdatePayload = { kind: "update", incidentId: incident.id, stage, impact, body };
  const diff = usePreview(published, payload, now);
  const { busy, error, save } = useSave(draft, payload);
  const f = error?.fields;

  return (
    <>
      <NotEditor role={role} />
      <Layout
        form={
          <form onSubmit={(e) => e.preventDefault()} noValidate aria-label="Post an update" className="grid gap-6">
            {error && <ErrorSummary message={error.message} fields={error.fields} labels={UPDATE_LABELS} />}
            <Choices<UpdateStatus>
              name="stage"
              legend="Stage"
              hint={isMaint ? undefined : "Resolved closes the incident. A regression after that is a new incident."}
              columns={2}
              value={stage}
              onChange={setStage}
              error={err(f, "stage")}
              options={allowed.map((s) => ({ value: s, label: UPDATE_LABEL[s] }))}
            />
            {!isMaint && (
              <div>
                <label htmlFor="f-impact" className="text-sm font-medium text-ink">
                  Severity after this update
                </label>
                <select
                  id="f-impact"
                  className="field mt-1.5 sm:max-w-xs"
                  value={impact}
                  onChange={(e) => setImpact(e.target.value as Impact)}
                  aria-invalid={err(f, "impact") ? true : undefined}
                  aria-describedby={described("impact", err(f, "impact"))}
                >
                  {(["degraded", "partial", "major"] as const).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
                <FieldError id="e-impact" error={err(f, "impact")} />
              </div>
            )}
            <TextField
              name="body"
              label="Update for customers"
              value={body}
              onChange={setBody}
              error={err(f, "body")}
              multiline
              rows={5}
              maxLength={2000}
            />
            <Buttons busy={busy} onSave={save} cancelHref={`/console/incidents/${incident.id}`} />
          </form>
        }
        preview={diff && <PublicPreview incidents={diff.nextIncidents} overrides={diff.nextOverrides} asOf={now} focus={diff.after} />}
      />
    </>
  );
}

/* ---------------------------------------------------------------- report */

const REPORT_LABELS: Record<string, string> = {
  customerImpact: "Customer impact",
  summary: "Summary",
  rootCause: "Root cause",
  changes: "What we changed",
};

export function ReportForm({
  incident,
  published,
  now,
  role,
  draft,
}: {
  incident: Incident;
  published: PublishedLayer;
  now: string;
  role: Role;
  draft?: Draft;
}) {
  const init = draft?.payload.kind === "report" ? draft.payload : null;
  const [customerImpact, setCustomerImpact] = useState(init?.customerImpact ?? incident.customerImpact);
  const [summary, setSummary] = useState(init?.summary ?? incident.report?.summary ?? "");
  const [rootCause, setRootCause] = useState(init?.rootCause ?? incident.report?.rootCause ?? "");
  const [changes, setChanges] = useState((init?.changes ?? incident.report?.changes ?? []).join("\n"));
  const payload: ReportPayload = {
    kind: "report",
    incidentId: incident.id,
    customerImpact,
    summary,
    rootCause,
    changes: changes.split("\n"),
  };
  const diff = usePreview(published, payload, now);
  const { busy, error, save } = useSave(draft, payload);
  const f = error?.fields;

  return (
    <>
      <NotEditor role={role} />
      <Layout
        form={
          <form onSubmit={(e) => e.preventDefault()} noValidate aria-label="Post-incident report" className="grid gap-6">
            {error && <ErrorSummary message={error.message} fields={error.fields} labels={REPORT_LABELS} />}
            <TextField
              name="customerImpact"
              label="Customer impact"
              hint="Who was affected, for how long, and what they saw. Numbers beat adjectives."
              value={customerImpact}
              onChange={setCustomerImpact}
              error={err(f, "customerImpact")}
              multiline
              rows={4}
              maxLength={2000}
            />
            <TextField
              name="summary"
              label="Summary"
              hint="One or two sentences a security reviewer can quote."
              value={summary}
              onChange={setSummary}
              error={err(f, "summary")}
              multiline
              rows={3}
              maxLength={1000}
            />
            <TextField
              name="rootCause"
              label="Root cause"
              hint="The mechanism, not the trigger. Why did it spread?"
              value={rootCause}
              onChange={setRootCause}
              error={err(f, "rootCause")}
              multiline
              rows={4}
              maxLength={2000}
            />
            <TextField
              name="changes"
              label="What we changed"
              hint="One change per line. Each should prevent or shorten a repeat."
              value={changes}
              onChange={setChanges}
              error={err(f, "changes")}
              multiline
              rows={4}
              maxLength={4000}
            />
            <Buttons busy={busy} onSave={save} cancelHref={`/console/incidents/${incident.id}`} />
          </form>
        }
        preview={
          diff && <PublicPreview incidents={diff.nextIncidents} overrides={diff.nextOverrides} asOf={now} focus={diff.after} report />
        }
      />
    </>
  );
}

/* ----------------------------------------------------------- maintenance */

const MAINT_LABELS: Record<string, string> = {
  title: "Title",
  regions: "Regions",
  components: "Components",
  startsAt: "Start",
  endsAt: "End",
  body: "Message",
};

function defaultWindow(now: string): [string, string] {
  const d = new Date(Date.parse(now) + 3 * 86_400_000);
  d.setUTCHours(2, 0, 0, 0);
  return [d.toISOString().replace(".000Z", "Z"), new Date(d.getTime() + 90 * 60_000).toISOString().replace(".000Z", "Z")];
}

function TimePair({ iso }: { iso: string }) {
  const local = useClientValue(() => (iso ? localLong(iso) : ""), "");
  if (!iso) return <span className="text-muted">Not set</span>;
  return (
    <>
      <span className="font-mono text-ink">{iso.slice(0, 16).replace("T", " ")} UTC</span>
      <span className="text-muted"> / </span>
      <span>{local || " "}</span>
    </>
  );
}

export function MaintenanceForm({ published, now, role, draft }: { published: PublishedLayer; now: string; role: Role; draft?: Draft }) {
  const init = draft?.payload.kind === "maintenance" ? draft.payload : null;
  const [defStart, defEnd] = defaultWindow(now);
  const [title, setTitle] = useState(init?.title ?? "");
  const [regions, setRegions] = useState<RegionKey[]>(init?.regions ?? []);
  const [components, setComponents] = useState<string[]>(init?.components ?? []);
  const [start, setStart] = useState(toInputUtc(init?.startsAt ?? defStart));
  const [end, setEnd] = useState(toInputUtc(init?.endsAt ?? defEnd));
  const [body, setBody] = useState(init?.body ?? "");
  const [customerImpact, setCustomerImpact] = useState(init?.customerImpact ?? "");
  const startsAt = fromInputUtc(start);
  const endsAt = fromInputUtc(end);
  const payload: MaintenancePayload = { kind: "maintenance", title, regions, components, startsAt, endsAt, body, customerImpact };
  const diff = usePreview(published, payload, now);
  const { busy, error, save } = useSave(draft, payload);
  const f = error?.fields;
  const zone = useClientValue(() => Intl.DateTimeFormat().resolvedOptions().timeZone, "your time zone");

  const timeInput = (key: "startsAt" | "endsAt", label: string, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={`f-${key}`} className="text-sm font-medium text-ink">
        {label} (UTC)
      </label>
      <input
        id={`f-${key}`}
        type="datetime-local"
        className="field mt-1.5"
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-invalid={err(f, key) ? true : undefined}
        aria-describedby={[`t-${key}`, err(f, key) ? `e-${key}` : ""].filter(Boolean).join(" ")}
      />
      <p id={`t-${key}`} className="mt-1.5 text-[13px] text-body">
        <TimePair iso={key === "startsAt" ? startsAt : endsAt} />
      </p>
      <FieldError id={`e-${key}`} error={err(f, key)} />
    </div>
  );

  return (
    <>
      <NotEditor role={role} />
      <Layout
        form={
          <form onSubmit={(e) => e.preventDefault()} noValidate aria-label="Schedule maintenance" className="grid gap-6">
            {error && <ErrorSummary message={error.message} fields={error.fields} labels={MAINT_LABELS} />}
            <TextField name="title" label="Title" value={title} onChange={setTitle} error={err(f, "title")} maxLength={120} />
            <RegionPicker value={regions} onChange={setRegions} error={err(f, "regions")} />
            <ComponentPicker value={components} onChange={setComponents} error={err(f, "components")} />
            <div>
              <div className="grid gap-4 sm:grid-cols-2">
                {timeInput("startsAt", "Start", start, setStart)}
                {timeInput("endsAt", "End", end, setEnd)}
              </div>
              <p className="mt-2 text-[13px] text-muted">
                Times are entered in UTC and shown beside them in {zone}.
                {startsAt && endsAt && Date.parse(endsAt) > Date.parse(startsAt) && <> Window: {duration(startsAt, endsAt)}.</>}
              </p>
            </div>
            <TextField
              name="body"
              label="Message to customers"
              hint="What will happen, whether anything is unavailable, and whether customers need to act."
              value={body}
              onChange={setBody}
              error={err(f, "body")}
              multiline
              rows={4}
              maxLength={2000}
            />
            <TextField
              name="customerImpact"
              label="Expected impact (optional)"
              value={customerImpact}
              onChange={setCustomerImpact}
              multiline
              rows={2}
              maxLength={2000}
            />
            <Buttons busy={busy} onSave={save} cancelHref="/console/maintenance" />
          </form>
        }
        preview={
          diff && (
            <PublicPreview
              incidents={diff.nextIncidents}
              overrides={diff.nextOverrides}
              asOf={now}
              focus={components.length && startsAt ? diff.after : null}
            />
          )
        }
      />
    </>
  );
}

/* --------------------------------------------------------------- status */

const STATUS_LABELS: Record<string, string> = { components: "Components", regions: "Regions", status: "New status" };
const STATUSES: Status[] = ["operational", "degraded", "partial", "major", "maintenance"];

export function StatusForm({
  published,
  now,
  role,
  draft,
  prefill,
}: {
  published: PublishedLayer;
  now: string;
  role: Role;
  draft?: Draft;
  prefill?: string;
}) {
  const init = draft?.payload.kind === "status" ? draft.payload : null;
  const [regions, setRegions] = useState<RegionKey[]>(
    init ? [...new Set(init.changes.map((c) => c.region).filter((r) => r !== "global"))] : [],
  );
  const [components, setComponents] = useState<string[]>(
    init ? [...new Set(init.changes.map((c) => c.component))] : prefill ? [prefill] : [],
  );
  const [status, setStatus] = useState<Status>(init?.changes[0]?.status ?? "degraded");
  const [note, setNote] = useState(init?.note ?? "");
  const changes: StatusChange[] = components.flatMap((c): StatusChange[] =>
    componentById(c)?.scope === "global"
      ? [{ component: c, region: "global", status }]
      : regions.map((r) => ({ component: c, region: r, status })),
  );
  const payload: StatusPayload = { kind: "status", changes, note };
  const diff = usePreview(published, payload, now);
  const { busy, error, save } = useSave(draft, payload);
  const f = error?.fields;
  const regionError =
    err(f, "regions") ??
    (err(f, "components") && components.length > 0 && regions.length === 0 ? "Choose at least one region." : undefined);

  return (
    <>
      <NotEditor role={role} />
      <Layout
        form={
          <form onSubmit={(e) => e.preventDefault()} noValidate aria-label="Change component status" className="grid gap-6">
            {error && <ErrorSummary message={error.message} fields={error.fields} labels={STATUS_LABELS} />}
            <RegionPicker value={regions} onChange={setRegions} error={regionError} />
            <ComponentPicker value={components} onChange={setComponents} error={err(f, "components")} />
            <Choices<Status>
              name="status"
              legend="New status"
              hint="A manual status wins over incidents until an incident on the same component is published."
              columns={2}
              value={status}
              onChange={setStatus}
              error={err(f, "status")}
              options={STATUSES.map((s) => ({
                value: s,
                label: (
                  <span className={`inline-flex items-center gap-1.5 s-${s}`}>
                    <StatusIcon status={s} />
                    {s === "maintenance" ? "Maintenance" : STATUS_LABEL[s]}
                  </span>
                ),
              }))}
            />
            <TextField
              name="note"
              label="Internal note (optional)"
              hint="Goes to the audit log only, never to customers."
              value={note}
              onChange={setNote}
              multiline
              rows={2}
              maxLength={500}
            />
            <Buttons busy={busy} onSave={save} cancelHref="/console" />
          </form>
        }
        preview={
          diff && (
            <div className="grid gap-5">
              <PublicPreview incidents={diff.nextIncidents} overrides={diff.nextOverrides} asOf={now} focus={null} />
              <div className="panel p-4">
                <DiffView diff={{ ...diff, fields: [] }} />
              </div>
            </div>
          )
        }
      />
    </>
  );
}

/* ------------------------------------------------------- review actions */

export function DraftActions({
  draft,
  role,
  requiresReason,
  editHref,
}: {
  draft: Draft;
  role: Role;
  requiresReason: boolean;
  editHref: string;
}) {
  const s = useSubmitter();
  const publishDialog = useDialog();
  const returnDialog = useDialog();
  const discardDialog = useDialog();
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const f = s.error?.fields;
  // The button that was pressed is gone after the refresh; put focus on the confirmation instead.
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const finish = (msg: string, close?: () => void) => () => {
    close?.();
    setDone(msg);
    s.router.refresh();
  };

  const publish = () =>
    s.run(
      { type: "publish", draftId: draft.id, ...(requiresReason ? { reason, confirmed } : {}) },
      finish("Published to your sandbox's public page.", publishDialog.close),
    );
  const sendBack = () =>
    s.run({ type: "return", draftId: draft.id, comment }, finish("Sent back to the editor with your comment.", returnDialog.close));
  const submit = () => s.run({ type: "submit", draftId: draft.id }, finish("Submitted. An Approver can now review it."));
  const discard = () =>
    s.run({ type: "discard", draftId: draft.id }, () => {
      discardDialog.close();
      s.router.push("/console/approvals");
      s.router.refresh();
    });

  if (done)
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className="border-l-2 border-[var(--s-operational)] bg-card px-4 py-3 text-[15px] text-ink outline-none"
      >
        {done}{" "}
        {done.startsWith("Published") && (
          <Link href="/console/preview" prefetch={false} className="underline underline-offset-2">
            Open the public page preview
          </Link>
        )}
      </div>
    );

  const inlineError = s.error && !publishDialog.isOpen && !returnDialog.isOpen && (
    <p role="alert" className="field-error mt-3 text-sm">
      {s.error.message}
    </p>
  );

  if (draft.state === "published") return null;

  if (role === "approver") {
    if (draft.state !== "submitted") return <p className="text-sm text-muted">Nothing to review until the Editor submits it.</p>;
    return (
      <div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-sm" disabled={s.busy} onClick={requiresReason ? publishDialog.open : publish}>
            Publish
          </button>
          <button type="button" className="btn-outline btn-sm" disabled={s.busy} onClick={returnDialog.open}>
            Send back
          </button>
        </div>
        {requiresReason && (
          <p className="mt-2 text-[13px] text-muted">This puts a component into major outage, so publishing asks for a stated reason.</p>
        )}
        {inlineError}

        <Dialog dialog={publishDialog} title="Publish a major outage">
          <p className="mt-2 text-[15px] leading-relaxed text-body">
            Customers in the affected regions will see a major outage. State why, so the decision is on the record next to who made it.
          </p>
          <form
            className="mt-5 grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void publish();
            }}
            noValidate
          >
            <div>
              <label htmlFor="f-reason" className="text-sm font-medium text-ink">
                Reason
              </label>
              <textarea
                id="f-reason"
                className="field mt-1.5"
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                aria-invalid={err(f, "reason") ? true : undefined}
                aria-describedby={["h-reason", err(f, "reason") ? "e-reason" : ""].filter(Boolean).join(" ")}
                data-autofocus
              />
              <p id="h-reason" className="mt-1 text-[13px] text-muted">
                At least {MIN_REASON} characters. Goes to the audit log with your role and the time.
              </p>
              <FieldError id="e-reason" error={err(f, "reason")} />
            </div>
            <div>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  aria-invalid={err(f, "confirm") ? true : undefined}
                  aria-describedby={err(f, "confirm") ? "e-confirm" : undefined}
                />
                <span>I have checked the affected regions and components, and this is a major outage.</span>
              </label>
              <FieldError id="e-confirm" error={err(f, "confirm")} />
            </div>
            {s.error && !f?.reason && !f?.confirm && (
              <p role="alert" className="field-error">
                {s.error.message}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn-outline btn-sm" onClick={publishDialog.close}>
                Cancel
              </button>
              <button type="submit" className="btn btn-sm" disabled={s.busy}>
                Publish major outage
              </button>
            </div>
          </form>
        </Dialog>

        <Dialog dialog={returnDialog} title="Send back to the editor">
          <form
            className="mt-4 grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void sendBack();
            }}
            noValidate
          >
            <div>
              <label htmlFor="f-comment" className="text-sm font-medium text-ink">
                What should change?
              </label>
              <textarea
                id="f-comment"
                className="field mt-1.5"
                rows={4}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                aria-invalid={err(f, "comment") ? true : undefined}
                aria-describedby={err(f, "comment") ? "e-comment" : undefined}
                data-autofocus
              />
              <FieldError id="e-comment" error={err(f, "comment")} />
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn-outline btn-sm" onClick={returnDialog.close}>
                Cancel
              </button>
              <button type="submit" className="btn btn-sm" disabled={s.busy}>
                Send back
              </button>
            </div>
          </form>
        </Dialog>
      </div>
    );
  }

  // Editor
  if (draft.state === "submitted")
    return <p className="text-sm text-muted">Waiting for an Approver. Switch role in the header to review it yourself.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-sm" disabled={s.busy} onClick={submit}>
          Submit for approval
        </button>
        <Link href={editHref} prefetch={false} className="btn-outline btn-sm">
          Edit
        </Link>
        <button type="button" className="btn-quiet" onClick={discardDialog.open}>
          Discard
        </button>
      </div>
      {inlineError}
      <Dialog dialog={discardDialog} title="Discard this draft?">
        <p className="mt-2 text-[15px] text-body">The draft is removed. The audit log keeps a record that it existed.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="btn-outline btn-sm" onClick={discardDialog.close} data-autofocus>
            Keep it
          </button>
          <button type="button" className="btn btn-sm" onClick={discard} disabled={s.busy}>
            Discard draft
          </button>
        </div>
      </Dialog>
    </div>
  );
}
