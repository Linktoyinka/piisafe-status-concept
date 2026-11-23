import type { DayRecord, Status } from "./types";

/** One letter per day keeps the markup tiny: o m d p x. */
export const STATUS_CODE: Record<Status, string> = {
  operational: "o",
  maintenance: "m",
  degraded: "d",
  partial: "p",
  major: "x",
};

/**
 * Paint the days as hard-edged gradient stops, merging runs of the same
 * state, so a 90-day bar is one element instead of 90.
 */
export function barGradient(days: DayRecord[]): string {
  const n = days.length;
  const stops: string[] = [];
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || days[i].status !== days[start].status) {
      const color = `var(--f-${days[start].status})`;
      stops.push(`${color} ${((start / n) * 100).toFixed(4)}%`, `${color} ${((i / n) * 100).toFixed(4)}%`);
      start = i;
    }
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
