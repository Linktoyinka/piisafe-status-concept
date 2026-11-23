import { sha256 } from "./sha256";
import type { Actor, AuditAction, AuditEntry } from "./types";

/** The `prev` of the first entry. */
export const GENESIS = "0".repeat(64);

export type AuditInput = {
  at: string;
  actor: Actor;
  action: AuditAction;
  target: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
};

/** Field order is fixed so the hash is stable across JSON round trips through MongoDB and exports. */
function digest(e: Omit<AuditEntry, "hash">): string {
  return sha256(JSON.stringify([e.seq, e.at, e.actor, e.action, e.target, e.summary, e.before, e.after, e.reason, e.prev]));
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

/**
 * The only way to write to the log. Returns a new frozen array that shares
 * every earlier entry unchanged; there is deliberately no update or delete.
 */
export function appendAudit(log: readonly AuditEntry[], input: AuditInput): readonly AuditEntry[] {
  const last = log[log.length - 1];
  const base: Omit<AuditEntry, "hash"> = {
    seq: last ? last.seq + 1 : 1,
    at: input.at,
    actor: input.actor,
    action: input.action,
    target: input.target,
    summary: input.summary,
    before: input.before === undefined ? null : structuredClone(input.before),
    after: input.after === undefined ? null : structuredClone(input.after),
    reason: input.reason ?? null,
    prev: last ? last.hash : GENESIS,
  };
  const entry = deepFreeze({ ...base, hash: digest(base) });
  return Object.freeze([...log, entry]);
}

export type ChainCheck = { ok: true; count: number; head: string } | { ok: false; brokenAt: number; count: number };

/** Recomputes every hash. An edited, removed or reordered entry breaks the chain at that point. */
export function verifyChain(log: readonly AuditEntry[]): ChainCheck {
  let prev = GENESIS;
  for (const [i, e] of log.entries()) {
    const { hash, ...rest } = e;
    if (e.prev !== prev || e.seq !== i + 1 || digest(rest) !== hash) return { ok: false, brokenAt: i + 1, count: log.length };
    prev = hash;
  }
  return { ok: true, count: log.length, head: prev };
}

/** Re-freezes a log read back from storage. */
export function freezeLog(log: AuditEntry[]): readonly AuditEntry[] {
  return Object.freeze(log.map((e) => deepFreeze(e)));
}

export const ACTION_LABEL: Record<AuditAction, string> = {
  "session.signed_in": "Signed in",
  "draft.created": "Draft created",
  "draft.edited": "Draft edited",
  "draft.discarded": "Draft discarded",
  "draft.submitted": "Submitted for approval",
  "draft.returned": "Sent back",
  "draft.approved": "Approved",
  "page.published": "Published",
  "component.status_changed": "Status changed",
  "demo.reset": "Demo reset",
};

export interface AuditFilter {
  actor?: string;
  action?: string;
  q?: string;
}

export function filterAudit(log: readonly AuditEntry[], f: AuditFilter): AuditEntry[] {
  const q = f.q?.trim().toLowerCase();
  return log.filter(
    (e) =>
      (!f.actor || e.actor === f.actor) &&
      (!f.action || e.action === f.action) &&
      (!q || `${e.summary} ${e.target} ${e.reason ?? ""}`.toLowerCase().includes(q)),
  );
}

/** The export a reviewer would attach to an evidence request. */
export function exportAudit(log: readonly AuditEntry[], exportedAt: string): string {
  const check = verifyChain(log);
  return JSON.stringify(
    {
      exported_at: exportedAt,
      algorithm: "sha256",
      chain: check.ok ? { verified: true, head: check.head } : { verified: false, broken_at: check.brokenAt },
      entries: log,
    },
    null,
    2,
  );
}
