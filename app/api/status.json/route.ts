import { statusSummary } from "@/lib/summary";

export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(statusSummary(), null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
