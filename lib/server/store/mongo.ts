import "server-only";
import type { AuditEntry, Draft } from "@/lib/console/types";
import { collections, type SandboxDoc } from "../db";
import { AuditConflictError, type SandboxRecord, type Store } from "./types";

const toRecord = ({ _id, ...rest }: SandboxDoc): SandboxRecord => ({ id: _id, ...rest });

/** MongoDB-backed store. Expiry is enforced by TTL indexes and by explicit checks on read. */
export const mongoStore: Store = {
  kind: "mongo",

  async countSandboxesSince(ipHash, since) {
    const c = await collections();
    return c.sandboxes.countDocuments({ ipHash, createdAt: { $gt: since } });
  },

  async createSandbox(sb, seed) {
    const c = await collections();
    const { id, ...rest } = sb;
    await c.sandboxes.insertOne({ _id: id, ...rest });
    await c.audit.insertMany(seed.audit.map((e) => ({ ...e, sandboxId: id, expiresAt: sb.expiresAt })));
    if (seed.drafts.length)
      await c.drafts.insertMany(seed.drafts.map((d) => ({ ...d, _id: `${id}:${d.id}`, sandboxId: id, expiresAt: sb.expiresAt })));
    await c.published.insertOne({ _id: id, sandboxId: id, ...seed.published, expiresAt: sb.expiresAt });
  },

  async getSandbox(id, now) {
    const c = await collections();
    // TTL deletion runs about once a minute, so check expiry explicitly too.
    const doc = await c.sandboxes.findOne({ _id: id, expiresAt: { $gt: now } });
    return doc ? toRecord(doc) : null;
  },

  async spendAction(id, limit, now) {
    const c = await collections();
    const doc = await c.sandboxes.findOneAndUpdate(
      { _id: id, expiresAt: { $gt: now }, actionCount: { $lt: limit } },
      { $inc: { actionCount: 1 } },
      { returnDocument: "after" },
    );
    return doc ? toRecord(doc) : null;
  },

  async loadDrafts(id) {
    const c = await collections();
    const docs = await c.drafts.find({ sandboxId: id }).sort({ createdAt: -1, _id: -1 }).toArray();
    return docs.map(({ _id, sandboxId: _s, expiresAt: _e, ...d }): Draft => d);
  },

  async loadPublished(id) {
    const c = await collections();
    const pub = await c.published.findOne({ _id: id });
    return { incidents: pub?.incidents ?? [], overrides: pub?.overrides ?? [] };
  },

  async listAudit(id): Promise<AuditEntry[]> {
    const c = await collections();
    return c.audit.list(id);
  },

  async appendAudit(id, entries, expiresAt) {
    const c = await collections();
    try {
      await c.audit.insertMany(entries.map((e) => ({ ...e, sandboxId: id, expiresAt })));
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw new AuditConflictError();
      throw e;
    }
  },

  async saveDraft(id, draft, expiresAt) {
    const c = await collections();
    await c.drafts.replaceOne({ _id: `${id}:${draft.id}`, sandboxId: id }, { ...draft, sandboxId: id, expiresAt }, { upsert: true });
  },

  async removeDraft(id, draftId) {
    const c = await collections();
    await c.drafts.deleteOne({ _id: `${id}:${draftId}`, sandboxId: id });
  },

  async savePublished(id, layer, expiresAt) {
    const c = await collections();
    await c.published.replaceOne({ _id: id }, { sandboxId: id, ...layer, expiresAt }, { upsert: true });
  },

  async setNextId(id, nextId) {
    const c = await collections();
    await c.sandboxes.updateOne({ _id: id }, { $set: { nextId } });
  },
};
