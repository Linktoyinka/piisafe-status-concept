import { AS_OF } from "@/data/asof";

const AS_OF_MS = Date.parse(AS_OF);

/**
 * The demo clock. Each sandbox starts at the sample data's moment
 * (23 Nov 2026, 13:40 UTC) and runs in real time from when it was created,
 * so a visitor's changes line up with the seeded incidents and today's bar.
 */
export function demoNow(clockStart: number, nowMs = Date.now()): string {
  const elapsed = Math.max(0, nowMs - clockStart);
  return new Date(AS_OF_MS + Math.floor(elapsed / 1000) * 1000).toISOString().replace(".000Z", "Z");
}
