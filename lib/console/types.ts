import type { Impact, Incident, RegionKey, Status, StatusOverride, UpdateStatus } from "@/lib/types";

/** Demo roles. In production these come from the identity provider's group claims. */
export type Role = "editor" | "approver";
export type Actor = Role | "system";

export type IncidentImpact = Exclude<Impact, "maintenance">;
export type IncidentStage = "investigating" | "identified" | "monitoring" | "resolved";
export type MaintenanceStage = "scheduled" | "in_progress" | "completed";

export interface NewIncidentPayload {
  kind: "incident";
  title: string;
  impact: IncidentImpact;
  regions: RegionKey[];
  components: string[];
  stage: Exclude<IncidentStage, "resolved">;
  /** The first customer-facing update. */
  body: string;
  /** Shown on the incident page under "Customer impact". */
  customerImpact: string;
}

export interface UpdatePayload {
  kind: "update";
  incidentId: string;
  stage: UpdateStatus;
  body: string;
  /** Severity after this update. Equal to the current one when unchanged. */
  impact: Impact;
}

export interface ReportPayload {
  kind: "report";
  incidentId: string;
  customerImpact: string;
  summary: string;
  rootCause: string;
  changes: string[];
}

export interface MaintenancePayload {
  kind: "maintenance";
  title: string;
  regions: RegionKey[];
  components: string[];
  startsAt: string;
  endsAt: string;
  body: string;
  customerImpact: string;
}

export interface StatusChange {
  component: string;
  region: RegionKey;
  status: Status;
}

export interface StatusPayload {
  kind: "status";
  changes: StatusChange[];
  /** Internal; goes to the audit log, never to the public page. */
  note: string;
}

export type Payload = NewIncidentPayload | UpdatePayload | ReportPayload | MaintenancePayload | StatusPayload;

export type DraftState = "draft" | "submitted" | "returned" | "published";

export interface Draft {
  id: string;
  payload: Payload;
  state: DraftState;
  createdBy: Role;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  /** Approver's comment when a draft is sent back. */
  returnedComment?: string;
  publishedAt?: string;
  /** Reason the approver gave when publishing a major outage. */
  publishReason?: string;
  /** The incident this draft created or changed, once published. */
  incidentId?: string;
}

export type AuditAction =
  | "session.signed_in"
  | "draft.created"
  | "draft.edited"
  | "draft.discarded"
  | "draft.submitted"
  | "draft.returned"
  | "draft.approved"
  | "page.published"
  | "component.status_changed"
  | "demo.reset";

export interface AuditEntry {
  seq: number;
  at: string;
  actor: Actor;
  action: AuditAction;
  /** What the action was about: a draft id, incident id or component/region. */
  target: string;
  summary: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  /** SHA-256 of the previous entry, or 64 zeros for the first. */
  prev: string;
  /** SHA-256 over this entry's fields and `prev`. */
  hash: string;
}

/** What is live on the public page beyond the seeded data. */
export interface PublishedLayer {
  /** Changed seeded incidents and incidents created in the console, full records. */
  incidents: Incident[];
  overrides: StatusOverride[];
}

export interface ConsoleState {
  version: 1;
  /** Real epoch ms when this demo session started; the demo clock runs from the sample data's time. */
  clockStart: number;
  role: Role | null;
  drafts: Draft[];
  audit: readonly AuditEntry[];
  published: PublishedLayer;
  /** Monotonic counter for ids. */
  nextId: number;
}
