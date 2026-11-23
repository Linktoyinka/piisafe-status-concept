import type { UpdateStatus } from "./types";

const UTC_DATE_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const UTC_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** "Nov 4, 2026, 08:47 UTC" — what the server renders before the viewer's zone is known. */
export function utcDateTime(iso: string): string {
  return `${UTC_DATE_TIME.format(new Date(iso))} UTC`;
}

/** "2026-11-04 08:47 UTC" — unambiguous, used in title attributes. */
export function utcStamp(iso: string): string {
  return iso.slice(0, 16).replace("T", " ") + " UTC";
}

/** For YYYY-MM-DD day keys. */
export function utcDay(day: string): string {
  return UTC_DATE.format(new Date(day + "T00:00:00Z"));
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function monthLabel(key: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(key + "-01T00:00:00Z"),
  );
}

/** "2 h 15 min", "28 min" */
export function duration(startIso: string, endIso: string): string {
  const mins = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export const UPDATE_LABEL: Record<UpdateStatus, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
};
