import { checkOrigin, errorResponse, json, parse, readBody, requireSession } from "@/lib/server/http";
import { runAction } from "@/lib/server/sandbox";
import { actionSchema } from "@/lib/server/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Every console change: save, submit, discard, return, publish. The role
 * is read from the signed session cookie; the workflow reducer decides.
 */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const session = await requireSession(req);
    const body = await readBody(req);
    const action = parse(actionSchema, body.data);
    const r = await runAction(session, action);
    return json({ ok: true, draftId: r.draftId ?? null, incidentId: r.incidentId ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
