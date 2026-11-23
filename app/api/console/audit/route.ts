import { exportAudit } from "@/lib/console/audit";
import { demoNow } from "@/lib/console/clock";
import { errorResponse, requireSession } from "@/lib/server/http";
import { HttpError, getSandbox, loadState } from "@/lib/server/sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The sandbox's audit log as JSON, with the chain verification result and head hash. */
export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const sb = await getSandbox(session.sandboxId);
    const state = sb && (await loadState(session.sandboxId, session.role));
    if (!sb || !state) throw new HttpError(401, "expired", "This demo session has expired.");
    const now = demoNow(sb.clockStart);
    return new Response(exportAudit(state.audit, now), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="piisafe-status-audit-${now.slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
