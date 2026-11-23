export type RegionId = "us" | "eu" | "uk" | "canada" | "apac";
/** A component either runs per region or once for every customer. */
export type RegionKey = RegionId | "global";
/** "all" is the overview across every region. */
export type View = RegionId | "all";

/** Ordered from best to worst; see STATUS_RANK in lib/status.ts. */
export type Status = "operational" | "maintenance" | "degraded" | "partial" | "major";
export type Impact = Exclude<Status, "operational">;

export type GroupId = "capture" | "detokenization" | "vaults" | "audit" | "developer";

export interface Region {
  id: RegionId;
  label: string;
  /** Longer name used in sentences, e.g. "the EU region". */
  name: string;
}

export interface ComponentGroup {
  id: GroupId;
  name: string;
  description: string;
}

export interface Component {
  id: string;
  name: string;
  group: GroupId;
  description: string;
  scope: "regional" | "global";
}

export type UpdateStatus =
  | "investigating"
  | "identified"
  | "monitoring"
  | "resolved"
  | "scheduled"
  | "in_progress"
  | "completed";

export interface IncidentUpdate {
  status: UpdateStatus;
  at: string; // ISO 8601, UTC
  body: string;
}

export interface Incident {
  id: string;
  title: string;
  impact: Impact;
  /** Regions affected. Use "global" for incidents on global components. */
  regions: RegionKey[];
  components: string[];
  /** When customer impact started (or maintenance window start). */
  startedAt: string;
  /** When impact ended. Missing means still open. */
  resolvedAt?: string;
  updates: IncidentUpdate[];
  customerImpact: string;
  report?: {
    summary: string;
    rootCause: string;
    changes: string[];
  };
}

export interface DayRecord {
  /** YYYY-MM-DD, UTC day */
  date: string;
  status: Status;
  /** 0..1 availability for the day */
  uptime: number;
  incidentIds: string[];
}
