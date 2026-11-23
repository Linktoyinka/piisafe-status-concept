import { INCIDENTS } from "@/data/incidents";
import { demoNow } from "@/lib/console/clock";
import { mergeIncidents } from "@/lib/console/merge";
import { errorResponse, json, requireSession } from "@/lib/server/http";
import { HttpError, getSandbox, loadState } from "@/lib/server/sandbox";
import { statusSummary } from "@/lib/summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** /api/status.json as it would read with this sandbox's published changes. */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const sb = await getSandbox(session.sandboxId);
    const state = sb && (await loadState(session.sandboxId, session.role));
    if (!sb || !state) throw new HttpError(401, "expired", "This demo session has expired.");
    const incidents = mergeIncidents(INCIDENTS, state.published.incidents);
    const origin = new URL(req.url).origin;
    const body = statusSummary(incidents, demoNow(sb.clockStart), state.published.overrides, `${origin}/console/preview`);
    return json({ ...body, page: { ...body.page, sandbox: true } }, 200, { "X-Robots-Tag": "noindex" });
  } catch (e) {
    return errorResponse(e);
  }
}
