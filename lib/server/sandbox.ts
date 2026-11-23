import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { INCIDENTS } from "@/data/incidents";
import { freezeLog } from "@/lib/console/audit";
import { demoNow } from "@/lib/console/clock";
import { seedState } from "@/lib/console/seed";
import type { ConsoleState, Role } from "@/lib/console/types";
import { WorkflowError, reduce, type Action, type Result } from "@/lib/console/workflow";
import { LIMITS, sessionSecret } from "./config";
import { getStore, type Store } from "./store";
import { AuditConflictError, type SandboxRecord } from "./store/types";
import type { Session } from "./session";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const WORKFLOW_STATUS: Record<WorkflowError["code"], number> = {
  forbidden: 403,
  invalid: 422,
  reason_required: 422,
  state: 409,
  not_found: 404,
};

/** Keyed with the session secret so the stored value cannot be reversed to an IP with a lookup table. */
export function hashIp(ip: string): string {
  return createHmac("sha256", sessionSecret()).update(`ip:${ip}`).digest("hex").slice(0, 32);
}

/** The caller's IP as reported by the platform proxy (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/* ---------------------------------------------------------------- create */

/** A new sandbox seeded with the sample data, subject to the per-IP hourly limit. */
export async function createSandbox(ipHash: string, nowMs = Date.now(), store?: Store): Promise<{ sandboxId: string; expiresAt: Date }> {
  const s = store ?? (await getStore());
  const recent = await s.countSandboxesSince(ipHash, new Date(nowMs - 3_600_000));
  if (recent >= LIMITS.sandboxesPerIpPerHour)
    throw new HttpError(429, "rate_limited", "Too many demo sessions from this network in the last hour. Try again later.");

  const sandboxId = randomBytes(12).toString("hex");
  const expiresAt = new Date(nowMs + LIMITS.sandboxTtlMs);
  const seed = seedState(nowMs);
  const record: SandboxRecord = {
    id: sandboxId,
    createdAt: new Date(nowMs),
    expiresAt,
    ipHash,
    actionCount: 0,
    clockStart: nowMs,
    nextId: seed.nextId,
  };
  try {
    await s.createSandbox(record, seed);
  } catch (e) {
    if (s.kind === "memory") throw new HttpError(503, "busy", "The demo is busy right now. Try again in a few minutes.");
    throw e;
  }
  return { sandboxId, expiresAt };
}

/* ------------------------------------------------------------------ read */

/** The sandbox if it exists and has not expired. */
export async function getSandbox(sandboxId: string, store?: Store): Promise<SandboxRecord | null> {
  return (store ?? (await getStore())).getSandbox(sandboxId, new Date());
}

/** Everything one sandbox holds, as the workflow reducer's state. Reads are always scoped by sandboxId. */
export async function loadState(sandboxId: string, role: Role | null, store?: Store): Promise<ConsoleState | null> {
  const s = store ?? (await getStore());
  const sb = await s.getSandbox(sandboxId, new Date());
  if (!sb) return null;
  const [drafts, published, audit] = await Promise.all([s.loadDrafts(sandboxId), s.loadPublished(sandboxId), s.listAudit(sandboxId)]);
  return { version: 1, clockStart: sb.clockStart, role, drafts, audit: freezeLog(audit), published, nextId: sb.nextId };
}

/* ----------------------------------------------------------------- write */

async function persist(s: Store, sandboxId: string, expiresAt: Date, before: ConsoleState, after: ConsoleState) {
  // Audit first: a concurrent writer fails here (same sequence number), before anything else changes.
  try {
    await s.appendAudit(sandboxId, after.audit.slice(before.audit.length), expiresAt);
  } catch (e) {
    if (e instanceof AuditConflictError) throw new HttpError(409, "conflict", "This sandbox changed in another tab. Reload and try again.");
    throw e;
  }
  const prev = new Map(before.drafts.map((d) => [d.id, JSON.stringify(d)]));
  const writes: Promise<unknown>[] = [];
  for (const d of after.drafts) if (prev.get(d.id) !== JSON.stringify(d)) writes.push(s.saveDraft(sandboxId, d, expiresAt));
  const kept = new Set(after.drafts.map((d) => d.id));
  for (const d of before.drafts) if (!kept.has(d.id)) writes.push(s.removeDraft(sandboxId, d.id));
  if (JSON.stringify(before.published) !== JSON.stringify(after.published))
    writes.push(s.savePublished(sandboxId, after.published, expiresAt));
  if (after.nextId !== before.nextId) writes.push(s.setNextId(sandboxId, after.nextId));
  await Promise.all(writes);
}

/** Counts the action against the sandbox's budget, atomically. */
async function spendAction(s: Store, sandboxId: string): Promise<SandboxRecord> {
  const sb = await s.spendAction(sandboxId, LIMITS.actionsPerSandbox, new Date());
  if (sb) return sb;
  if (await s.getSandbox(sandboxId, new Date()))
    throw new HttpError(
      429,
      "action_limit",
      `This demo sandbox has used its ${LIMITS.actionsPerSandbox} actions. Reset it to start again.`,
    );
  throw new HttpError(401, "expired", "This demo session has expired. Sign in again.");
}

/**
 * The one server path for every console change. The role comes from the
 * signed session, never from the request body; the reducer decides what that
 * role may do.
 */
export async function runAction(session: Session, action: Action, store?: Store): Promise<Result> {
  const s = store ?? (await getStore());
  const sb = await spendAction(s, session.sandboxId);
  const state = await loadState(session.sandboxId, session.role, s);
  if (!state) throw new HttpError(401, "expired", "This demo session has expired. Sign in again.");
  let result: Result;
  try {
    result = reduce(state, action, demoNow(sb.clockStart), INCIDENTS);
  } catch (e) {
    if (e instanceof WorkflowError) throw new HttpError(WORKFLOW_STATUS[e.code], e.code, e.message, e.fields);
    throw e;
  }
  await persist(s, session.sandboxId, sb.expiresAt, state, result.state);
  return result;
}

/** Sign in or switch role. Reuses the visitor's sandbox while it is alive in the current store. */
export async function signIn(existing: Session | null, role: Role, ipHash: string) {
  const s = await getStore();
  const sb = existing ? await s.getSandbox(existing.sandboxId, new Date()) : null;
  const { sandboxId, expiresAt } = sb ? { sandboxId: sb.id, expiresAt: sb.expiresAt } : await createSandbox(ipHash, Date.now(), s);
  await runAction({ sandboxId, role, exp: 0 }, { type: "signIn", role }, s);
  return { sandboxId, role, expiresAt };
}

/**
 * A fresh sandbox from the seed. The old one is left untouched (its audit
 * log is never deleted by code) and expires with its TTL.
 */
export async function resetSandbox(session: Session, ipHash: string) {
  const s = await getStore();
  const { sandboxId, expiresAt } = await createSandbox(ipHash, Date.now(), s);
  const state = (await loadState(sandboxId, session.role, s))!;
  const result = reduce(state, { type: "reset", clockStart: state.clockStart, seedState: state }, demoNow(state.clockStart), INCIDENTS);
  await persist(s, sandboxId, expiresAt, state, result.state);
  await runAction({ sandboxId, role: session.role, exp: 0 }, { type: "signIn", role: session.role }, s);
  return { sandboxId, role: session.role, expiresAt };
}
