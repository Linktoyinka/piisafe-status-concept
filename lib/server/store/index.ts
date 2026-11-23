import "server-only";
import { allowMemoryMongo } from "../config";
import { getDb } from "../db";
import { createMemoryStore } from "./memory";
import { mongoStore } from "./mongo";
import type { Store } from "./types";

export type { Store, StoreKind } from "./types";

/** How long a decision (Mongo or memory) is trusted before probing again. */
const DECISION_TTL_MS = 60_000;
/** A sleeping Atlas cluster should not hold up the page for long. */
const PING_TIMEOUT_MS = 2_500;
/** The local in-memory mongod can take longer on its first start. */
const LOCAL_START_TIMEOUT_MS = 60_000;

type Choice = { store: Store; at: number };
const g = globalThis as unknown as { __piiMemoryStore?: Store; __piiStoreChoice?: Choice };

export function memoryStore(): Store {
  g.__piiMemoryStore ??= createMemoryStore();
  return g.__piiMemoryStore;
}

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms).unref?.());
}

/** Short, secret-free description of a connection failure for the server log. */
function describe(e: unknown): string {
  const name = e instanceof Error ? e.name : "Error";
  const message = e instanceof Error ? e.message : String(e);
  return `${name}: ${message.replace(/mongodb(\+srv)?:\/\/\S+/g, "mongodb://<redacted>").slice(0, 160)}`;
}

/** Pings MongoDB within the time limit. Never throws. */
export async function pingMongo(): Promise<boolean> {
  if (!process.env.MONGODB_URI && !allowMemoryMongo()) return false;
  const ping = getDb().then((db) => db.command({ ping: 1 }));
  // The race may abandon the ping; keep its eventual rejection from going unhandled.
  ping.catch(() => {});
  try {
    await Promise.race([ping, timeout(process.env.MONGODB_URI ? PING_TIMEOUT_MS : LOCAL_START_TIMEOUT_MS)]);
    return true;
  } catch (e) {
    console.warn(`[store] MongoDB unavailable, using the in-memory store (${describe(e)})`);
    return false;
  }
}

/**
 * The store for this request: MongoDB when it answers a ping, otherwise the
 * in-memory store. The decision is cached for a minute so a sleeping cluster
 * costs one slow request per minute, not one per request.
 * `CONSOLE_STORE=memory` forces the in-memory store.
 */
export async function getStore(): Promise<Store> {
  if (process.env.CONSOLE_STORE === "memory") return memoryStore();
  const cached = g.__piiStoreChoice;
  if (cached && Date.now() - cached.at < DECISION_TTL_MS) return cached.store;
  const store = (await pingMongo()) ? mongoStore : memoryStore();
  g.__piiStoreChoice = { store, at: Date.now() };
  return store;
}

/** A request failed on MongoDB: use the in-memory store until the next probe. */
export function markMongoFailed(e: unknown): void {
  console.warn(`[store] MongoDB request failed, switching to the in-memory store for a minute (${describe(e)})`);
  g.__piiStoreChoice = { store: memoryStore(), at: Date.now() };
}

/** Forget the cached decision (health checks and tests). */
export function resetStoreChoice(): void {
  g.__piiStoreChoice = undefined;
}

/** True for driver errors that mean MongoDB itself is unavailable. */
export function isMongoUnavailable(e: unknown): boolean {
  const name = e instanceof Error ? e.name : "";
  return /^Mongo(ServerSelection|Network|NetworkTimeout|Topology|NotConnected)?Error$/.test(name) && name !== "MongoServerError";
}
