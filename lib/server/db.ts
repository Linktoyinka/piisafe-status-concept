import "server-only";
import { MongoClient, type Collection, type Db } from "mongodb";
import type { AuditEntry, Draft, PublishedLayer } from "@/lib/console/types";
import { allowMemoryMongo, dbName } from "./config";

export interface SandboxDoc {
  _id: string;
  createdAt: Date;
  expiresAt: Date;
  ipHash: string;
  actionCount: number;
  /** Real epoch ms the demo clock started. */
  clockStart: number;
  nextId: number;
}

export interface DraftDoc extends Draft {
  _id: string;
  sandboxId: string;
  expiresAt: Date;
}

export interface PublishedDoc extends PublishedLayer {
  _id: string;
  sandboxId: string;
  expiresAt: Date;
}

export interface AuditDoc extends AuditEntry {
  sandboxId: string;
  expiresAt: Date;
}

type Cached = { client: MongoClient; db: Db; ready: Promise<void> };

/**
 * One client per process, cached on globalThis so dev hot reloads and warm
 * serverless invocations reuse the connection pool.
 */
const g = globalThis as unknown as { __piiMongo?: Promise<Cached> };

async function connect(): Promise<Cached> {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    if (!allowMemoryMongo()) throw new Error("MONGODB_URI must be set.");
    // Local dev and tests: a real mongod started in memory. Kept out of the bundle (serverExternalPackages).
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    const server = await MongoMemoryServer.create();
    uri = server.getUri();
  }
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
  } catch (e) {
    await client.close().catch(() => {});
    throw e;
  }
  const db = client.db(dbName());
  return { client, db, ready: ensureIndexes(db) };
}

/** Idempotent: createIndex is a no-op when the same index already exists. */
async function ensureIndexes(db: Db): Promise<void> {
  const ttl = { expireAfterSeconds: 0, name: "ttl_expiresAt" };
  await Promise.all([
    db.collection("sandboxes").createIndex({ expiresAt: 1 }, ttl),
    db.collection("sandboxes").createIndex({ ipHash: 1, createdAt: -1 }, { name: "ip_recent" }),
    db.collection("drafts").createIndex({ expiresAt: 1 }, ttl),
    db.collection("drafts").createIndex({ sandboxId: 1, updatedAt: -1 }, { name: "sandbox_drafts" }),
    db.collection("published").createIndex({ expiresAt: 1 }, ttl),
    db.collection("audit").createIndex({ expiresAt: 1 }, ttl),
    // A rewrite or a gap in the chain cannot be inserted twice at the same position.
    db.collection("audit").createIndex({ sandboxId: 1, seq: 1 }, { unique: true, name: "sandbox_seq_unique" }),
  ]);
}

export async function getDb(): Promise<Db> {
  g.__piiMongo ??= connect().catch((e) => {
    g.__piiMongo = undefined;
    throw e;
  });
  const c = await g.__piiMongo;
  await c.ready;
  return c.db;
}

export async function collections() {
  const db = await getDb();
  return {
    sandboxes: db.collection<SandboxDoc>("sandboxes"),
    drafts: db.collection<DraftDoc>("drafts"),
    published: db.collection<PublishedDoc>("published"),
    audit: auditStore(db.collection<AuditDoc>("audit")),
  };
}

/**
 * The audit collection is only reachable through this wrapper, which can
 * insert and read. There is no update or delete path in the code; entries
 * leave only through the TTL index when the whole sandbox expires.
 */
function auditStore(c: Collection<AuditDoc>) {
  return {
    insertMany: (docs: AuditDoc[]) => (docs.length ? c.insertMany(docs, { ordered: true }) : Promise.resolve(null)),
    list: (sandboxId: string) =>
      c
        .find({ sandboxId }, { projection: { _id: 0, sandboxId: 0, expiresAt: 0 } })
        .sort({ seq: 1 })
        .toArray() as Promise<AuditEntry[]>,
  };
}
