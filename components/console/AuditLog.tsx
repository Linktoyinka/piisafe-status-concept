"use client";

import { useMemo, useState } from "react";
import { ACTION_LABEL, filterAudit } from "@/lib/console/audit";
import type { AuditAction, AuditEntry } from "@/lib/console/types";
import { ROLE_LABEL } from "@/lib/console/workflow";

const ACTOR_LABEL: Record<string, string> = { ...ROLE_LABEL, system: "System" };

export interface AuditFilters {
  actor: string;
  action: string;
  q: string;
}

function Json({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted">{label}</p>
      <pre
        className="mt-1 max-h-64 overflow-auto bg-[var(--hover)] p-3 font-mono text-[12px] leading-relaxed text-body"
        role="region"
        aria-label={`${label} JSON`}
        tabIndex={0}
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function Row({ e }: { e: AuditEntry }) {
  const hasDetail = e.before !== null || e.after !== null || e.reason;
  return (
    <tr>
      <td className="whitespace-nowrap font-mono text-[13px] text-muted">
        <span className="block">{e.at.slice(0, 10)}</span>
        <span className="block text-body">{e.at.slice(11, 19)} UTC</span>
      </td>
      <td className="text-body">{ACTOR_LABEL[e.actor]}</td>
      <td className="min-w-[14rem]">
        <span className="text-[13px] text-muted">{ACTION_LABEL[e.action]}</span>
        <span className="block text-ink">{e.summary}</span>
        {e.reason && (
          <span className="mt-0.5 block text-[13px] text-body">
            <span className="text-muted">Reason: </span>
            {e.reason}
          </span>
        )}
        {hasDetail && (
          <details className="mt-1.5">
            <summary className="inline-flex min-h-8 cursor-pointer items-center text-[13px] text-ink underline underline-offset-2">
              Before and after
            </summary>
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              <Json label="Before" value={e.before} />
              <Json label="After" value={e.after} />
            </div>
          </details>
        )}
      </td>
      <td className="hidden font-mono text-[12px] text-muted lg:table-cell">
        <span className="block">#{e.seq}</span>
        <span className="block" title={e.hash}>
          {e.hash.slice(0, 10)}
        </span>
      </td>
    </tr>
  );
}

/**
 * Filters apply as you change them and are mirrored in the URL so a filtered
 * view can be shared. The server renders the same filtered list first, and the
 * form still works as a plain GET without JavaScript.
 */
export function AuditLog({ entries, initial }: { entries: AuditEntry[]; initial: AuditFilters }) {
  const [f, setF] = useState<AuditFilters>(initial);
  const shown = useMemo(() => filterAudit(entries, f).reverse(), [entries, f]);
  const active = Boolean(f.actor || f.action || f.q);

  const update = (key: keyof AuditFilters, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) params.set(k, v);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  return (
    <>
      <form
        method="get"
        role="search"
        aria-label="Filter the audit log"
        className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[10rem_14rem_1fr_auto] lg:items-end"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="grid gap-1.5 text-sm text-muted">
          Actor
          <select name="actor" value={f.actor} onChange={(e) => update("actor", e.target.value)} className="field">
            <option value="">Anyone</option>
            <option value="editor">Editor</option>
            <option value="approver">Approver</option>
            <option value="system">System</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-muted">
          Action
          <select name="action" value={f.action} onChange={(e) => update("action", e.target.value)} className="field">
            <option value="">Any action</option>
            {(Object.keys(ACTION_LABEL) as AuditAction[]).map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-muted">
          Search
          <input
            name="q"
            type="search"
            value={f.q}
            maxLength={100}
            onChange={(e) => update("q", e.target.value)}
            className="field"
            placeholder="Component, incident, reason"
          />
        </label>
        <button
          type="button"
          className="btn-outline btn-sm min-h-[2.75rem]"
          disabled={!active}
          onClick={() => {
            setF({ actor: "", action: "", q: "" });
            window.history.replaceState(null, "", window.location.pathname);
          }}
        >
          Clear filters
        </button>
      </form>

      <p className="mt-5 text-sm text-muted" role="status">
        Showing {shown.length} of {entries.length} entries, newest first. Times are the demo clock, UTC.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="ctable">
          <caption className="sr-only">Audit log entries</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Actor</th>
              <th scope="col">What happened</th>
              <th scope="col" className="hidden lg:table-cell">
                Entry
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <Row key={e.seq} e={e} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
