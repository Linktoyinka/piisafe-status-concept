import "server-only";
import type { AuditEntry, Draft, PublishedLayer } from "@/lib/console/types";

export type StoreKind = "mongo" | "memory";

export interface SandboxRecord {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  ipHash: string;
  actionCount: number;
  /** Real epoch ms the demo clock started. */
  clockStart: number;
  nextId: number;
}

export interface SandboxSeed {
  drafts: Draft[];
  audit: readonly AuditEntry[];
  published: PublishedLayer;
}

/** Another writer already appended at this position of the audit chain. */
export class AuditConflictError extends Error {
  constructor() {
    super("Audit sequence already taken");
    this.name = "AuditConflictError";
  }
}

/**
 * Everything the console needs from persistence, scoped by sandbox id.
 * MongoStore is the normal implementation; MemoryStore keeps the console
 * usable when MongoDB is asleep or unreachable. Both enforce expiry, and
 * the audit log in both can only be appended to and read.
 */
export interface Store {
  readonly kind: StoreKind;
  /** Sandboxes created by this IP hash since `since`, for the per-IP limit. */
  countSandboxesSince(ipHash: string, since: Date): Promise<number>;
  createSandbox(sandbox: SandboxRecord, seed: SandboxSeed): Promise<void>;
  /** The sandbox if it exists and has not expired at `now`. */
  getSandbox(id: string, now: Date): Promise<SandboxRecord | null>;
  /** Atomically counts one action if the sandbox is alive and under `limit`; null otherwise. */
  spendAction(id: string, limit: number, now: Date): Promise<SandboxRecord | null>;
  /** Newest first. */
  loadDrafts(id: string): Promise<Draft[]>;
  loadPublished(id: string): Promise<PublishedLayer>;
  /** Oldest first. */
  listAudit(id: string): Promise<AuditEntry[]>;
  /** Appends entries; throws AuditConflictError if any position (seq) is already taken. */
  appendAudit(id: string, entries: readonly AuditEntry[], expiresAt: Date): Promise<void>;
  saveDraft(id: string, draft: Draft, expiresAt: Date): Promise<void>;
  removeDraft(id: string, draftId: string): Promise<void>;
  savePublished(id: string, layer: PublishedLayer, expiresAt: Date): Promise<void>;
  setNextId(id: string, nextId: number): Promise<void>;
}
