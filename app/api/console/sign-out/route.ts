import { checkOrigin, errorResponse, redirect } from "@/lib/server/http";
import { clearCookieHeader } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Drops the session cookie. The sandbox itself expires with its TTL. */
export function POST(req: Request) {
  try {
    checkOrigin(req);
    return redirect("/console", clearCookieHeader());
  } catch (e) {
    return errorResponse(e);
  }
}
