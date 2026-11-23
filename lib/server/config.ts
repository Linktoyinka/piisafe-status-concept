import "server-only";
import { randomBytes } from "node:crypto";

/** Positive integer from the environment, or the default. Used only to relax limits for automated test runs. */
function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** Limits that keep a public demo cheap to run and hard to abuse. */
export const LIMITS = {
  /** Sandboxes one IP (hashed) may create per hour. */
  sandboxesPerIpPerHour: envInt("CONSOLE_MAX_SANDBOXES_PER_HOUR", 10),
  /** Console actions per sandbox over its lifetime. */
  actionsPerSandbox: 300,
  /** Request body limit for console API calls, in bytes. */
  maxBodyBytes: 16 * 1024,
  /** Every sandbox and its documents expire this long after creation. */
  sandboxTtlMs: 24 * 60 * 60 * 1000,
};

export const COOKIE = "pii_console";

const onVercel = Boolean(process.env.VERCEL);

export function dbName(): string {
  return process.env.MONGODB_DB || "piisafe_status_demo";
}

/** Shared across route-handler and page bundles, which are separate module instances. */
const g = globalThis as unknown as { __piiDevSecret?: Uint8Array };

/**
 * SESSION_SECRET signs the session cookie and salts IP hashes. It is required
 * on Vercel. Locally, a random per-process secret is used if it is missing
 * (sessions then end when the server restarts). Never logged.
 */
export function sessionSecret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (onVercel) throw new Error("SESSION_SECRET must be set (32+ characters).");
  g.__piiDevSecret ??= new Uint8Array(randomBytes(32));
  return g.__piiDevSecret;
}

/** In-memory MongoDB is for local dev and tests only, never on Vercel. */
export function allowMemoryMongo(): boolean {
  return !process.env.MONGODB_URI && !onVercel;
}
