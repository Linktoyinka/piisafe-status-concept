"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Role } from "@/lib/console/types";

/* ------------------------------------------------------------------- api */

export interface ApiError {
  code: string;
  message: string;
  fields: Record<string, string>;
}

export type ApiResult = { ok: true; draftId: string | null; incidentId: string | null } | { ok: false; error: ApiError };

/** Shape of /api/console/actions responses (see app/api/console/actions/route.ts). */
interface ActionResponse {
  draftId?: string | null;
  incidentId?: string | null;
  error?: Partial<ApiError>;
}

/** POSTs one console action. The server decides whether this role may do it. */
export async function callAction(action: unknown): Promise<ApiResult> {
  try {
    const res = await fetch("/api/console/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    const body = (await res.json().catch(() => ({}))) as ActionResponse;
    if (res.ok) return { ok: true, draftId: body.draftId ?? null, incidentId: body.incidentId ?? null };
    return {
      ok: false,
      error: { code: body.error?.code ?? "error", message: body.error?.message ?? "Request failed.", fields: body.error?.fields ?? {} },
    };
  } catch {
    return {
      ok: false,
      error: { code: "network", message: "Could not reach the server. Check your connection and try again.", fields: {} },
    };
  }
}

/* ------------------------------------------------------------------- nav */

const NAV = [
  { href: "/console", label: "Overview", match: (p: string) => p === "/console" },
  {
    href: "/console/incidents",
    label: "Incidents",
    match: (p: string) => p.startsWith("/console/incidents") || p.startsWith("/console/status"),
  },
  { href: "/console/maintenance", label: "Maintenance", match: (p: string) => p.startsWith("/console/maintenance") },
  {
    href: "/console/approvals",
    label: "Approvals",
    match: (p: string) => p.startsWith("/console/approvals") || p.startsWith("/console/drafts"),
  },
  { href: "/console/audit", label: "Audit log", match: (p: string) => p.startsWith("/console/audit") },
  { href: "/console/preview", label: "Public page preview", match: (p: string) => p.startsWith("/console/preview") },
];

export function ConsoleNav({ pending }: { pending: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Console" className="cnav">
      <ul className="flex flex-wrap gap-x-1 lg:block">
        {NAV.map((n) => (
          <li key={n.href}>
            <Link href={n.href} prefetch={false} aria-current={n.match(path) ? "page" : undefined}>
              <span>{n.label}</span>
              {n.label === "Approvals" && pending > 0 && (
                <span className="ml-2 text-[13px] text-muted">
                  {pending}
                  <span className="sr-only"> awaiting approval</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Hidden `next` so a plain form post returns to the current page. */
export function NextField() {
  const path = usePathname();
  return <input type="hidden" name="next" value={path} />;
}

export function RoleSwitch({ role }: { role: Role }) {
  const other: Role = role === "editor" ? "approver" : "editor";
  return (
    <form method="post" action="/api/console/session" className="inline">
      <NextField />
      <input type="hidden" name="role" value={other} />
      <button type="submit" className="btn-outline btn-sm">
        Switch to {other === "editor" ? "Editor" : "Approver"}
      </button>
    </form>
  );
}

/* ---------------------------------------------------------------- dialog */

/** Open state for a <Dialog>. */
export function useDialog() {
  const [isOpen, setOpen] = useState(false);
  return { isOpen, open: () => setOpen(true), close: () => setOpen(false) };
}

/**
 * Native modal dialog: focus moves inside on open, Escape closes, and focus
 * returns to the control that opened it.
 */
export function Dialog({ dialog, title, children }: { dialog: ReturnType<typeof useDialog>; title: string; children: React.ReactNode }) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { isOpen, close } = dialog;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (isOpen && !el.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      el.querySelector<HTMLElement>("[data-autofocus], textarea, input, button")?.focus();
    } else if (!isOpen && el.open) {
      el.close();
    }
  }, [isOpen]);
  return (
    <dialog
      ref={ref}
      className="cdialog"
      aria-labelledby={id}
      onClose={() => {
        close();
        opener.current?.focus();
      }}
    >
      <div className="p-5 md:p-6">
        <h2 id={id} className="text-[19px] font-medium tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

export function ResetSandbox() {
  const d = useDialog();
  return (
    <>
      <button type="button" onClick={d.open} className="btn-quiet text-[13px]">
        Reset sandbox
      </button>
      <Dialog dialog={d} title="Reset this sandbox?">
        <p className="mt-2 text-[15px] leading-relaxed text-body">
          You get a fresh sandbox with the sample data: one draft waiting for approval and nothing published. Your current drafts and
          published changes are left behind and expire with the old sandbox.
        </p>
        <form method="post" action="/api/console/reset" className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className="btn-outline btn-sm" onClick={d.close} data-autofocus>
            Cancel
          </button>
          <button type="submit" className="btn btn-sm">
            Reset sandbox
          </button>
        </form>
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------ form bits */

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="field-error">
      {error}
    </p>
  );
}

/** Shown above a form after a failed save; links jump to each field. */
export function ErrorSummary({
  message,
  fields,
  labels,
}: {
  message: string;
  fields: Record<string, string>;
  labels: Record<string, string>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [message, fields]);
  const keys = Object.keys(fields).filter((k) => labels[k]);
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="mb-6 border border-[var(--s-major)] bg-card px-4 py-3 outline-none">
      <p className="text-[15px] font-medium text-ink">{message}</p>
      {keys.length > 0 && (
        <ul className="mt-1.5 grid gap-1 text-sm">
          {keys.map((k) => (
            <li key={k}>
              <a href={`#f-${k}`} className="s-major underline underline-offset-2">
                {labels[k]}: {fields[k]}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function useSubmitter() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (action: unknown, onOk: (r: { draftId: string | null; incidentId: string | null }) => void) => {
    setBusy(true);
    setError(null);
    const r = await callAction(action);
    setBusy(false);
    if (r.ok) onOk(r);
    else setError(r.error);
    return r;
  };
  return { busy, error, setError, run, router };
}
