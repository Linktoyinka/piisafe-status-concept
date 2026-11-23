import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { appendAudit, exportAudit, filterAudit, verifyChain } from "@/lib/console/audit";
import { demoNow } from "@/lib/console/clock";
import { mergeIncidents } from "@/lib/console/merge";
import { seedState } from "@/lib/console/seed";
import { sha256 } from "@/lib/console/sha256";
import type { ConsoleState, NewIncidentPayload, Payload } from "@/lib/console/types";
import {
  STAGE_NEXT,
  WorkflowError,
  canTransition,
  currentStage,
  diffDraft,
  reduce,
  validatePayload,
  type Action,
} from "@/lib/console/workflow";
import { effectiveStatus } from "@/lib/status";
import { statusSummary } from "@/lib/summary";
import type { StatusOverride } from "@/lib/types";
import { buildView } from "@/lib/view";

const T0 = "2026-11-23T14:00:00Z";
const at = (mins: number) => new Date(Date.parse(T0) + mins * 60_000).toISOString().replace(".000Z", "Z");

function run(state: ConsoleState, action: Action, now = T0) {
  return reduce(state, action, now, INCIDENTS);
}

function expectError(fn: () => unknown, code: WorkflowError["code"]): WorkflowError {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(WorkflowError);
    expect((e as WorkflowError).code).toBe(code);
    return e as WorkflowError;
  }
  throw new Error(`expected a ${code} error`);
}

const euIncident: NewIncidentPayload = {
  kind: "incident",
  title: "Elevated detokenize errors in the EU region",
  impact: "partial",
  regions: ["eu"],
  components: ["detokenize-api"],
  stage: "investigating",
  body: "Some detokenize requests in the EU region are returning 503. We are investigating.",
  customerImpact: "",
};

/** Editor drafts and submits, Approver publishes. Returns the state and the new incident id. */
function publish(state: ConsoleState, payload: Payload, now = T0, reason?: string) {
  let s = run({ ...state, role: "editor" }, { type: "save", payload, submit: true }, now).state;
  const id = s.drafts[0]!.id;
  s = { ...s, role: "approver" };
  const r = run(s, { type: "publish", draftId: id, reason, confirmed: Boolean(reason) }, now);
  return { state: r.state, incidentId: r.incidentId!, draftId: id };
}

describe("sha256", () => {
  it("matches node:crypto, including padding boundaries and unicode", () => {
    for (const msg of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(119), "Zürich – 東京 – São Paulo"]) {
      expect(sha256(msg)).toBe(createHash("sha256").update(msg, "utf8").digest("hex"));
    }
  });
});

describe("incident state transitions", () => {
  it("moves forward through investigating, identified, monitoring, resolved", () => {
    expect(canTransition("investigating", "identified")).toBe(true);
    expect(canTransition("identified", "monitoring")).toBe(true);
    expect(canTransition("monitoring", "resolved")).toBe(true);
    expect(canTransition("investigating", "resolved")).toBe(true);
  });

  it("allows a step back from monitoring to identified, never back to investigating", () => {
    expect(canTransition("monitoring", "identified")).toBe(true);
    expect(canTransition("identified", "investigating")).toBe(false);
    expect(canTransition("monitoring", "investigating")).toBe(false);
  });

  it("treats resolved and completed as terminal", () => {
    expect(STAGE_NEXT.resolved).toEqual([]);
    expect(STAGE_NEXT.completed).toEqual([]);
  });

  it("derives maintenance stage from its window", () => {
    const m = INCIDENTS.find((i) => i.id === "canada-kms-grant-rotation")!;
    expect(currentStage(m, AS_OF)).toBe("scheduled");
    expect(currentStage(m, "2026-11-26T07:30:00Z")).toBe("in_progress");
    expect(currentStage(m, "2026-11-26T08:00:00Z")).toBe("completed");
  });

  it("runs a new incident from investigating to resolved and stamps times at publish", () => {
    const first = publish(seedState(0), euIncident, T0);
    let state = first.state;
    const { incidentId } = first;
    const live = () => mergeIncidents(INCIDENTS, state.published.incidents).find((i) => i.id === incidentId)!;
    expect(live().startedAt).toBe(T0);
    expect(currentStage(live(), T0)).toBe("investigating");

    for (const [stage, mins] of [
      ["identified", 20],
      ["monitoring", 45],
      ["resolved", 70],
    ] as const) {
      ({ state } = publish(state, { kind: "update", incidentId, stage, impact: "partial", body: `Now ${stage}.` }, at(mins)));
      expect(currentStage(live(), at(mins))).toBe(stage);
      expect(live().updates[0]).toMatchObject({ status: stage, at: at(mins) });
    }
    expect(live().resolvedAt).toBe(at(70));
    expect(live().updates).toHaveLength(4);

    // Nothing after resolved.
    const errors = validatePayload(
      { kind: "update", incidentId, stage: "monitoring", impact: "partial", body: "Regressed again." },
      state.published,
      { seed: INCIDENTS, asOf: at(80) },
    );
    expect(errors.stage).toMatch(/resolved/i);
  });

  it("rejects a skipped-back stage on save", () => {
    const s = seedState(0);
    const e = expectError(
      () =>
        run(
          { ...s, role: "editor" },
          {
            type: "save",
            payload: {
              kind: "update",
              incidentId: "apac-siem-export-delay",
              stage: "investigating",
              impact: "degraded",
              body: "Looking again.",
            },
          },
        ),
      "invalid",
    );
    expect(e.fields.stage).toContain("Monitoring");
  });

  it("only accepts a post-incident report on a resolved incident", () => {
    const report: Payload = {
      kind: "report",
      incidentId: "apac-siem-export-delay",
      customerImpact: "x",
      summary: "y",
      rootCause: "z",
      changes: ["a"],
    };
    expect(validatePayload(report, seedState(0).published, { seed: INCIDENTS, asOf: T0 }).summary).toMatch(/resolved/);
    const ok = { ...report, incidentId: "eu-detokenize-latency" };
    expect(validatePayload(ok, seedState(0).published, { seed: INCIDENTS, asOf: T0 })).toEqual({});
  });
});

describe("approval rules", () => {
  it("an Editor cannot publish, even their own submitted draft", () => {
    const s = { ...seedState(0), role: "editor" as const };
    expectError(() => run(s, { type: "publish", draftId: "DR-1040" }), "forbidden");
  });

  it("an Approver cannot write drafts", () => {
    const s = { ...seedState(0), role: "approver" as const };
    expectError(() => run(s, { type: "save", payload: euIncident }), "forbidden");
  });

  it("only submitted drafts can be published", () => {
    let s = run({ ...seedState(0), role: "editor" }, { type: "save", payload: euIncident }).state;
    s = { ...s, role: "approver" };
    expectError(() => run(s, { type: "publish", draftId: s.drafts[0]!.id }), "state");
  });

  it("publishes the seeded resolve update and the public page goes back to operational", () => {
    const s = { ...seedState(0), role: "approver" as const };
    expect(buildView("all").overall.headline).toBe("Degraded performance in APAC");
    const next = run(s, { type: "publish", draftId: "DR-1040" }).state;
    const incidents = mergeIncidents(INCIDENTS, next.published.incidents);
    expect(buildView("all", incidents, T0, next.published.overrides).overall.headline).toBe("All systems operational");
    expect(next.drafts.find((d) => d.id === "DR-1040")!.state).toBe("published");
  });

  it("a major outage needs a stated reason and a confirmation", () => {
    let s = run({ ...seedState(0), role: "editor" }, { type: "save", payload: { ...euIncident, impact: "major" }, submit: true }).state;
    const id = s.drafts[0]!.id;
    s = { ...s, role: "approver" };
    const e1 = expectError(() => run(s, { type: "publish", draftId: id }), "reason_required");
    expect(Object.keys(e1.fields).sort()).toEqual(["confirm", "reason"]);
    const e2 = expectError(() => run(s, { type: "publish", draftId: id, reason: "too short", confirmed: true }), "reason_required");
    expect(Object.keys(e2.fields)).toEqual(["reason"]);
    const e3 = expectError(
      () => run(s, { type: "publish", draftId: id, reason: "EU detokenize 503 rate above 40% for 10 minutes" }),
      "reason_required",
    );
    expect(Object.keys(e3.fields)).toEqual(["confirm"]);

    const reason = "EU detokenize 503 rate above 40% for 10 minutes";
    const ok = run(s, { type: "publish", draftId: id, reason, confirmed: true }).state;
    const approved = ok.audit.find((a) => a.action === "draft.approved" && a.target === id)!;
    expect(approved.reason).toBe(reason);
    expect(ok.audit.filter((a) => a.action === "component.status_changed" && a.seq > approved.seq)).toHaveLength(1);
  });

  it("a manual status change to major outage also needs a reason", () => {
    const payload: Payload = { kind: "status", changes: [{ component: "vault-storage", region: "uk", status: "major" }], note: "" };
    const diff = diffDraft(seedState(0).published, { payload }, { seed: INCIDENTS, asOf: T0 });
    expect(diff.requiresReason).toBe(true);
    expect(diff.cells).toEqual([{ component: "vault-storage", region: "uk", before: "operational", after: "major" }]);
  });

  it("a non-major change publishes without a reason", () => {
    const payload: Payload = { kind: "status", changes: [{ component: "vault-storage", region: "uk", status: "degraded" }], note: "" };
    const { state } = publish(seedState(0), payload);
    expect(state.published.overrides).toHaveLength(1);
  });

  it("sending back needs a comment and returns the draft for editing", () => {
    const s = { ...seedState(0), role: "approver" as const };
    expectError(() => run(s, { type: "return", draftId: "DR-1040", comment: "" }), "invalid");
    const next = run(s, { type: "return", draftId: "DR-1040", comment: "Say when the backlog drained." }).state;
    expect(next.drafts.find((d) => d.id === "DR-1040")).toMatchObject({
      state: "returned",
      returnedComment: "Say when the backlog drained.",
    });
    // The editor can now edit it again.
    const edited = run(
      { ...next, role: "editor" },
      {
        type: "save",
        draftId: "DR-1040",
        payload: {
          kind: "update",
          incidentId: "apac-siem-export-delay",
          stage: "resolved",
          impact: "degraded",
          body: "Backlog drained at 13:24 UTC.",
        },
      },
    ).state;
    expect(edited.drafts.find((d) => d.id === "DR-1040")!.state).toBe("draft");
  });

  it("refuses to publish a draft that no longer applies", () => {
    let s = run(
      { ...seedState(0), role: "editor" },
      {
        type: "save",
        payload: { kind: "update", incidentId: "apac-siem-export-delay", stage: "monitoring", impact: "degraded", body: "Still draining." },
        submit: true,
      },
    ).state;
    const stale = s.drafts[0]!.id;
    s = run({ ...s, role: "approver" }, { type: "publish", draftId: "DR-1040" }).state; // resolves it first
    expectError(() => run(s, { type: "publish", draftId: stale }), "invalid");
  });
});

describe("audit log", () => {
  it("is a valid hash chain from the seed", () => {
    const check = verifyChain(seedState(0).audit);
    expect(check.ok).toBe(true);
    expect(check.count).toBeGreaterThan(20);
  });

  it("append returns a new log and leaves every earlier entry untouched", () => {
    const log = seedState(0).audit;
    const next = appendAudit(log, { at: T0, actor: "editor", action: "draft.created", target: "DR-1", summary: "x" });
    expect(next).toHaveLength(log.length + 1);
    expect(log).toHaveLength(next.length - 1);
    next.slice(0, -1).forEach((e, i) => expect(e).toBe(log[i]));
    expect(next.at(-1)!.prev).toBe(log.at(-1)!.hash);
  });

  it("entries and the log are frozen", () => {
    const log = seedState(0).audit;
    expect(() => {
      (log[0] as { summary: string }).summary = "rewritten";
    }).toThrow(TypeError);
    expect(() => (log as unknown as unknown[]).pop()).toThrow(TypeError);
    expect(() => (log as unknown as unknown[]).splice(0, 1)).toThrow(TypeError);
  });

  it("detects an edited or deleted entry", () => {
    const copy = JSON.parse(JSON.stringify(seedState(0).audit));
    copy[4].summary = "Nothing to see here";
    expect(verifyChain(copy)).toMatchObject({ ok: false, brokenAt: 5 });
    const removed = JSON.parse(JSON.stringify(seedState(0).audit));
    removed.splice(3, 1);
    expect(verifyChain(removed)).toMatchObject({ ok: false, brokenAt: 4 });
  });

  it("every workflow action only appends, and records actor, time and before/after", () => {
    let s = seedState(0);
    const start = s.audit;
    s = run(s, { type: "signIn", role: "editor" }).state;
    s = run(s, { type: "save", payload: euIncident }, at(1)).state;
    const id = s.drafts[0]!.id;
    s = run(s, { type: "submit", draftId: id }, at(2)).state;
    s = run(s, { type: "signIn", role: "approver" }, at(3)).state;
    s = run(s, { type: "publish", draftId: id }, at(4)).state;
    expect(s.audit.slice(0, start.length)).toEqual(start);
    const added = s.audit.slice(start.length).map((e) => [e.actor, e.action]);
    expect(added).toEqual([
      ["editor", "session.signed_in"],
      ["editor", "draft.created"],
      ["editor", "draft.submitted"],
      ["approver", "session.signed_in"],
      ["approver", "draft.approved"],
      ["approver", "page.published"],
      ["approver", "component.status_changed"],
    ]);
    const change = s.audit.at(-1)!;
    expect(change).toMatchObject({
      at: at(4),
      target: "detokenize-api/eu",
      before: { status: "operational" },
      after: { status: "partial" },
    });
    expect(verifyChain(s.audit).ok).toBe(true);
  });

  it("filters and exports with the chain head", () => {
    const log = seedState(0).audit;
    expect(filterAudit(log, { actor: "approver" }).every((e) => e.actor === "approver")).toBe(true);
    expect(filterAudit(log, { q: "snowflake" }).length).toBeGreaterThan(0);
    const out = JSON.parse(exportAudit(log, T0));
    expect(out.chain.verified).toBe(true);
    expect(out.entries).toHaveLength(log.length);
  });
});

describe("rollup with console overrides", () => {
  const eu: StatusOverride = { component: "detokenize-api", region: "eu", status: "major", since: "2026-11-23T13:10:00Z" };

  it("a manual status wins over incidents while it is set", () => {
    const quiet: StatusOverride = { component: "siem-export", region: "apac", status: "operational", since: AS_OF };
    expect(effectiveStatus("siem-export", "apac", INCIDENTS, AS_OF, [quiet])).toBe("operational");
    expect(buildView("all", INCIDENTS, AS_OF, [quiet]).overall.headline).toBe("All systems operational");
  });

  it("a one-region major outage rolls up to partial across all regions and stays major in that region", () => {
    const all = buildView("all", INCIDENTS, AS_OF, [eu]);
    const detok = all.groups.flatMap((g) => g.components).find((c) => c.component.id === "detokenize-api")!;
    expect(detok.status).toBe("partial");
    expect(all.overall.headline).toBe("Partial outage in EU");
    expect(buildView("eu", INCIDENTS, AS_OF, [eu]).overall.headline).toBe("Major outage in EU");
    expect(buildView("us", INCIDENTS, AS_OF, [eu]).overall.headline).toBe("All systems operational");
  });

  it("colours today's bar and counts downtime from when it was set", () => {
    const today = buildView("eu", INCIDENTS, AS_OF, [eu])
      .groups.flatMap((g) => g.components)
      .find((c) => c.component.id === "detokenize-api")!
      .days.at(-1)!;
    expect(today.status).toBe("major");
    // 30 of the 820 minutes so far today were down.
    expect(today.uptime).toBeCloseTo(1 - 30 / 820, 10);
    expect(today.incidentIds).toEqual([]);
  });

  it("publishing an incident on the same cell takes back the manual status", () => {
    let { state } = publish(seedState(0), {
      kind: "status",
      changes: [{ component: "detokenize-api", region: "eu", status: "degraded" }],
      note: "",
    });
    expect(state.published.overrides).toHaveLength(1);
    ({ state } = publish(state, euIncident, at(5)));
    expect(state.published.overrides).toHaveLength(0);
    const incidents = mergeIncidents(INCIDENTS, state.published.incidents);
    expect(effectiveStatus("detokenize-api", "eu", incidents, at(5), state.published.overrides)).toBe("partial");
  });

  it("feeds the JSON summary", () => {
    const json = statusSummary(INCIDENTS, AS_OF, [eu]);
    expect(json.regions.eu?.status).toBe("major");
    expect(json.status.description).toBe("Partial outage in EU");
  });
});

describe("demo clock", () => {
  it("starts at the sample data's moment and runs in real time", () => {
    expect(demoNow(1_000_000, 1_000_000)).toBe(AS_OF);
    expect(demoNow(1_000_000, 1_000_000 + 12 * 60_000 + 999)).toBe("2026-11-23T13:52:00Z");
  });
});
