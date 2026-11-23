import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Role } from "@/lib/console/types";
import { COOKIE, LIMITS, sessionSecret } from "./config";

export interface Session {
  sandboxId: string;
  role: Role;
  /** Sandbox expiry, epoch seconds. */
  exp: number;
}

const SANDBOX_ID = /^[a-f0-9]{24}$/;

/** Signs a session for one sandbox and role. It expires when the sandbox does. */
export async function signSession(s: { sandboxId: string; role: Role; expiresAt: Date }): Promise<string> {
  return new SignJWT({ sid: s.sandboxId, role: s.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(s.expiresAt.getTime() / 1000))
    .sign(sessionSecret());
}

/**
 * Verifies signature (HMAC-SHA256, compared in constant time by jose), algorithm,
 * expiry and claim shapes. Returns null for anything else.
 */
export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    const role = payload.role;
    // The sandbox id goes into Mongo filters, so it must be exactly the shape we issue.
    if (typeof payload.sid !== "string" || !SANDBOX_ID.test(payload.sid)) return null;
    if ((role !== "editor" && role !== "approver") || typeof payload.exp !== "number") return null;
    return { sandboxId: payload.sid, role, exp: payload.exp };
  } catch {
    return null;
  }
}

export function cookieHeader(token: string, expiresAt: Date): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.min(maxAge, LIMITS.sandboxTtlMs / 1000)}`;
}

export function clearCookieHeader(): string {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function tokenFromCookieHeader(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return undefined;
}

/** For server components. */
export async function currentSession(): Promise<Session | null> {
  const jar = await cookies();
  return verifySession(jar.get(COOKIE)?.value);
}
