import "server-only";
import type { AuditEntry, Draft, PublishedLayer } from "@/lib/console/types";
import { AuditConflictError, type SandboxRecord, type Store } from "./types";

interface Bucket {
  sandbox: SandboxRecord;
  drafts: Map<string, Draft>;
  published: PublishedLayer;
  audit: AuditEntry[];
}

/** Upper bound on live in-process sandboxes, so a fallback instance cannot be filled up. */
export const MEMORY_MAX_SANDBOXES = 500;

const clone = <T>(v: T): T => structuredClone(v);

/**
 * In-process store used when MongoDB is asleep or unreachable. Same rules as
 * the Mongo store: reads are scoped by sandbox id, expired sandboxes are
 * invisible and swept, and the audit list only ever grows (a position that
 * is already taken is refused). Data lives as long as this server instance.
 */
export function createMemoryStore(): Store {
  const buckets = new Map<string, Bucket>();

  const live = (id: string, now = new Date()): Bucket | undefined => {
    const b = buckets.get(id);
    if (!b) return undefined;
    if (b.sandbox.expiresAt.getTime() <= now.getTime()) {
      // The whole sandbox expires at once, like the TTL index in MongoDB.
      buckets.delete(id);
      return undefined;
    }
    return b;
  };

  const sweep = (now: Date) => {
    for (const [id, b] of buckets) if (b.sandbox.expiresAt.getTime() <= now.getTime()) buckets.delete(id);
  };

  return {
    kind: "memory",

    countSandboxesSince(ipHash, since) {
      let n = 0;
      for (const b of buckets.values()) if (b.sandbox.ipHash === ipHash && b.sandbox.createdAt.getTime() > since.getTime()) n++;
      return Promise.resolve(n);
    },

    createSandbox(sb, seed) {
      sweep(new Date());
      if (buckets.size >= MEMORY_MAX_SANDBOXES) return Promise.reject(new Error("Memory store is full"));
      buckets.set(sb.id, {
        sandbox: clone(sb),
        drafts: new Map(seed.drafts.map((d) => [d.id, clone(d)])),
        published: clone(seed.published),
        audit: seed.audit.map(clone),
      });
      return Promise.resolve();
    },

    getSandbox(id, now) {
      const b = live(id, now);
      return Promise.resolve(b ? clone(b.sandbox) : null);
    },

    spendAction(id, limit, now) {
      const b = live(id, now);
      if (!b || b.sandbox.actionCount >= limit) return Promise.resolve(null);
      b.sandbox.actionCount += 1;
      return Promise.resolve(clone(b.sandbox));
    },

    loadDrafts(id) {
      const b = live(id);
      const drafts = b ? [...b.drafts.values()].map(clone) : [];
      drafts.sort((x, y) => y.createdAt.localeCompare(x.createdAt) || y.id.localeCompare(x.id, undefined, { numeric: true }));
      return Promise.resolve(drafts);
    },

    loadPublished(id) {
      const b = live(id);
      return Promise.resolve(b ? clone(b.published) : { incidents: [], overrides: [] });
    },

    listAudit(id) {
      const b = live(id);
      return Promise.resolve(b ? b.audit.map(clone) : []);
    },

    appendAudit(id, entries) {
      const b = live(id);
      if (!b) return Promise.reject(new Error("Sandbox not found"));
      const taken = new Set(b.audit.map((e) => e.seq));
      if (entries.some((e) => taken.has(e.seq))) return Promise.reject(new AuditConflictError());
      b.audit.push(...entries.map(clone));
      return Promise.resolve();
    },

    saveDraft(id, draft) {
      live(id)?.drafts.set(draft.id, clone(draft));
      return Promise.resolve();
    },

    removeDraft(id, draftId) {
      live(id)?.drafts.delete(draftId);
      return Promise.resolve();
    },

    savePublished(id, layer) {
      const b = live(id);
      if (b) b.published = clone(layer);
      return Promise.resolve();
    },

    setNextId(id, nextId) {
      const b = live(id);
      if (b) b.sandbox.nextId = nextId;
      return Promise.resolve();
    },
  };
}
