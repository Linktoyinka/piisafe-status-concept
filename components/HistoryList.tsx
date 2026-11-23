"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { duration, monthKey, monthLabel } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/status";
import type { Impact, RegionKey } from "@/lib/types";
import { LocalTime } from "./LocalTime";
import { StatusIcon } from "./StatusMark";

export interface HistoryItem {
  id: string;
  title: string;
  impact: Impact;
  regions: RegionKey[];
  components: string[];
  startedAt: string;
  resolvedAt?: string;
  state: "open" | "upcoming" | "closed";
  hasReport: boolean;
  summary: string;
  href: string;
}

const SEVERITIES: Impact[] = ["major", "partial", "degraded", "maintenance"];

type Filters = { region: string; component: string; severity: string };
const EMPTY: Filters = { region: "", component: "", severity: "" };

export function HistoryList({
  items,
  regions,
  groups,
}: {
  items: HistoryItem[];
  regions: { id: string; label: string }[];
  groups: { name: string; components: { id: string; name: string }[] }[];
}) {
  const [f, setF] = useState<Filters>(EMPTY);

  // Filters live in the URL so a filtered view can be shared with a reviewer.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // Read once after hydration: the page is prerendered, so the URL is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setF({ region: q.get("region") ?? "", component: q.get("component") ?? "", severity: q.get("severity") ?? "" });
  }, []);

  const update = (key: keyof Filters, value: string) => {
    const next = { ...f, [key]: value };
    setF(next);
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  const shown = useMemo(
    () =>
      items.filter(
        (i) =>
          (!f.region || i.regions.includes(f.region as RegionKey) || i.regions.includes("global")) &&
          (!f.component || i.components.includes(f.component)) &&
          (!f.severity || i.impact === f.severity),
      ),
    [items, f],
  );

  const months = useMemo(() => {
    const keys = [...new Set(items.map((i) => monthKey(i.startedAt)))].sort().reverse();
    return keys.map((k) => ({ key: k, items: shown.filter((i) => monthKey(i.startedAt) === k) }));
  }, [items, shown]);

  const names = useMemo(() => Object.fromEntries(groups.flatMap((g) => g.components.map((c) => [c.id, c.name]))), [groups]);
  const regionName = (r: string) => (r === "global" ? "Global" : (regions.find((x) => x.id === r)?.label ?? r));
  const active = f.region || f.component || f.severity;

  return (
    <>
      <form
        className="grid gap-3 sm:grid-cols-3 md:grid-cols-[1fr_1.4fr_1fr_auto] md:items-end"
        onSubmit={(e) => e.preventDefault()}
        aria-label="Filter incidents"
      >
        <label className="grid gap-1.5 text-sm text-muted">
          Region
          <select className="field" value={f.region} onChange={(e) => update("region", e.target.value)}>
            <option value="">All regions</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-muted">
          Component
          <select className="field" value={f.component} onChange={(e) => update("component", e.target.value)}>
            <option value="">All components</option>
            {groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {g.components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-muted">
          Severity
          <select className="field" value={f.severity} onChange={(e) => update("severity", e.target.value)}>
            <option value="">Any severity</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setF(EMPTY);
            window.history.replaceState(null, "", window.location.pathname);
          }}
          disabled={!active}
          className="min-h-11 border border-border bg-card px-4 text-sm font-medium text-ink hover:bg-hover disabled:cursor-default disabled:text-muted disabled:hover:bg-card sm:col-span-3 md:col-span-1"
        >
          Clear filters
        </button>
      </form>

      <p className="mt-5 text-sm text-muted" aria-live="polite">
        Showing {shown.length} of {items.length} incidents and maintenance windows
      </p>

      <div className="mt-8 grid gap-12">
        {months.map((m) => (
          <section key={m.key} aria-labelledby={`m-${m.key}`}>
            <h2 id={`m-${m.key}`} className="text-[24px] font-medium tracking-[-0.02em] text-ink md:text-[28px]">
              {monthLabel(m.key)}
            </h2>
            {m.items.length === 0 ? (
              <p className="mt-4 border-t border-border-soft pt-4 text-[15px] text-muted">
                {active ? "Nothing matches these filters this month." : "No incidents this month."}
              </p>
            ) : (
              <ul className="panel mt-4 divide-y divide-[var(--border-soft)]">
                {m.items.map((i) => (
                  <li key={i.id} className="px-5 py-5 md:px-6">
                    <div className="flex items-start gap-3">
                      <StatusIcon status={i.impact} size={18} className="mt-[3px]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-6">
                          <h3 className="text-[16px] font-medium leading-snug text-ink">
                            <Link prefetch={false} href={i.href} className="hover:underline hover:underline-offset-4">
                              {i.title}
                            </Link>
                          </h3>
                          <span className="shrink-0 text-sm text-muted">
                            <LocalTime iso={i.startedAt} />
                          </span>
                        </div>
                        <p className="mt-1.5 text-[15px] leading-relaxed text-body">{i.summary}</p>
                        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                          <span className={`s-${i.impact}`}>{STATUS_LABEL[i.impact]}</span>
                          <span aria-hidden="true" className="text-faint">
                            /
                          </span>
                          <span>
                            {i.state === "open"
                              ? "Ongoing"
                              : i.state === "upcoming"
                                ? `Scheduled, ${duration(i.startedAt, i.resolvedAt!)}`
                                : duration(i.startedAt, i.resolvedAt!)}
                          </span>
                          <span aria-hidden="true" className="text-faint">
                            /
                          </span>
                          <span>{i.regions.length === 5 ? "All regions" : i.regions.map(regionName).join(", ")}</span>
                          <span aria-hidden="true" className="text-faint">
                            /
                          </span>
                          <span>{i.components.map((c) => names[c] ?? c).join(", ")}</span>
                          {i.hasReport && (
                            <>
                              <span aria-hidden="true" className="text-faint">
                                /
                              </span>
                              <Link
                                prefetch={false}
                                href={`${i.href}#post-incident-report`}
                                className="text-ink underline underline-offset-2"
                              >
                                Post-incident report
                              </Link>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
