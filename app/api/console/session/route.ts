import { errorResponse, checkOrigin, json, parse, readBody, redirect, safeNext } from "@/lib/server/http";
import { clientIp, hashIp, signIn } from "@/lib/server/sandbox";
import { signInSchema } from "@/lib/server/schemas";
import { cookieHeader, signSession, tokenFromCookieHeader, verifySession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Demo sign-in and role switch: { role: "editor" | "approver" }. Creates a
 * private sandbox on first sign-in and keeps it when the role changes.
 * Accepts JSON or a plain form post (then redirects to `next`).
 */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readBody(req);
    const data = body.data as Record<string, unknown>;
    const { role } = parse(signInSchema, { role: data.role });
    const existing = await verifySession(tokenFromCookieHeader(req.headers.get("cookie")));
    const s = await signIn(existing, role, hashIp(clientIp(req)));
    const cookie = cookieHeader(await signSession(s), s.expiresAt);
    if (body.kind === "form") return redirect(safeNext(data.next), cookie);
    return json({ role: s.role, expiresAt: s.expiresAt.toISOString() }, 200, { "Set-Cookie": cookie });
  } catch (e) {
    return errorResponse(e);
  }
}
