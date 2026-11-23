import { checkOrigin, errorResponse, json, readBody, redirect, requireSession } from "@/lib/server/http";
import { clientIp, hashIp, resetSandbox } from "@/lib/server/sandbox";
import { cookieHeader, signSession } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts a fresh sandbox from the sample data and moves the session to it. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const session = await requireSession(req);
    const body = await readBody(req);
    const s = await resetSandbox(session, hashIp(clientIp(req)));
    const cookie = cookieHeader(await signSession(s), s.expiresAt);
    if (body.kind === "form") return redirect("/console", cookie);
    return json({ ok: true, expiresAt: s.expiresAt.toISOString() }, 200, { "Set-Cookie": cookie });
  } catch (e) {
    return errorResponse(e);
  }
}
