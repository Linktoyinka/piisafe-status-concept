const DT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "23 Nov, 13:52 UTC" */
export function utcShort(iso: string): string {
  return `${DT.format(new Date(iso))} UTC`;
}

/** Value for <input type="datetime-local"> holding a UTC time. */
export function toInputUtc(iso: string): string {
  return iso.slice(0, 16);
}

/** "2026-11-26T07:00" (typed as UTC) to ISO, or "" if incomplete. */
export function fromInputUtc(v: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00Z` : "";
}

/** "Thu 26 Nov, 08:00 WAT" in the viewer's own zone. */
export function localLong(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export function hoursLeft(expiresAt: Date | string, nowMs = Date.now()): number {
  return Math.max(0, Math.round((new Date(expiresAt).getTime() - nowMs) / 3_600_000));
}
