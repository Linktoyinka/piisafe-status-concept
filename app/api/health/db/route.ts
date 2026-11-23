import { createHash, timingSafeEqual } from "node:crypto";
import { json } from "@/lib/server/http";
import { getStore, pingMongo, resetStoreChoice } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Constant-time comparison of two strings of any length. */
function sameSecret(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Daily keep-alive for the MongoDB Atlas free cluster, called by Vercel Cron
 * (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET` when the
 * CRON_SECRET environment variable is set; anything else is refused. Returns
 * whether MongoDB answered and which store the console is using. No secrets.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (!sameSecret(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return json({ ok: false, error: "unauthorized" }, 401);
  } else if (process.env.VERCEL) {
    return json({ ok: false, error: "CRON_SECRET is not configured" }, 503);
  }
  const ok = await pingMongo();
  // A fresh decision, so a cluster that just woke up is used straight away.
  resetStoreChoice();
  const store = await getStore();
  return json({ ok, store: store.kind, checkedAt: new Date().toISOString() }, ok ? 200 : 503);
}
