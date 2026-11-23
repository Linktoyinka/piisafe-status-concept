import "server-only";
import { LIMITS } from "./config";
import { HttpError } from "./sandbox";
import { tokenFromCookieHeader, verifySession, type Session } from "./session";
import { isMongoUnavailable, markMongoFailed } from "./store";
import type { z } from "zod";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: { code: e.code, message: e.message, fields: e.fields } }, e.status);
  if (isMongoUnavailable(e)) {
    markMongoFailed(e);
    return json(
      { error: { code: "store_unavailable", message: "The demo database is waking up. Sign in again to continue in demo data mode." } },
      503,
    );
  }
  console.error("console api error", e instanceof Error ? e.name : "unknown");
  return json({ error: { code: "server_error", message: "Something went wrong on our side." } }, 500);
}

/** Mutations must come from this site: SameSite=Lax covers most cases, the Origin check covers the rest. */
export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origin).host !== host) throw new HttpError(403, "bad_origin", "Cross-site requests are not allowed.");
}

export type Body = { kind: "json" | "form"; data: unknown };

/** Reads at most LIMITS.maxBodyBytes; accepts JSON or a plain HTML form post. */
export async function readBody(req: Request): Promise<Body> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > LIMITS.maxBodyBytes) throw new HttpError(413, "too_large", "Request body is too large.");
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > LIMITS.maxBodyBytes) throw new HttpError(413, "too_large", "Request body is too large.");
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/x-www-form-urlencoded")) return { kind: "form", data: Object.fromEntries(new URLSearchParams(raw)) };
  try {
    return { kind: "json", data: raw ? JSON.parse(raw) : {} };
  } catch {
    throw new HttpError(400, "bad_json", "Body is not valid JSON.");
  }
}

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const issue of r.error.issues) {
      // payload.title -> title, so forms can tie the message to the field.
      const path = issue.path.map(String);
      const key = (path[0] === "payload" ? path[1] : undefined) ?? (path.join(".") || "body");
      fields[key] ??= issue.message;
    }
    throw new HttpError(400, "bad_request", "The request did not match the expected shape.", fields);
  }
  return r.data;
}

export async function requireSession(req: Request): Promise<Session> {
  const s = await verifySession(tokenFromCookieHeader(req.headers.get("cookie")));
  if (!s) throw new HttpError(401, "signed_out", "Sign in to the console first.");
  return s;
}

const SAFE_PATH = /^[\w/.\-?=&%]+$/;

/** Only same-site console paths, so a form's `next` cannot redirect elsewhere. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string") return "/console";
  const scoped = value === "/console" || value.startsWith("/console/") || value.startsWith("/console?");
  const traversal = value.includes("..") || value.includes("//");
  return scoped && !traversal && value.length <= 200 && SAFE_PATH.test(value) ? value : "/console";
}

export function redirect(location: string, cookie?: string): Response {
  const headers: Record<string, string> = { Location: location, "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(null, { status: 303, headers });
}
