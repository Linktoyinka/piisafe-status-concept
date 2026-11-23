import { describe, expect, it } from "vitest";
import { AS_OF, INCIDENTS } from "@/data/incidents";
import { fromInputUtc, hoursLeft, localLong, toInputUtc, utcShort } from "@/lib/console/format";
import { mergeIncidents } from "@/lib/console/merge";
import { seedState } from "@/lib/console/seed";
import type { ConsoleState, MaintenancePayload, Payload } from "@/lib/console/types";
import {
  KIND_LABEL,
  WorkflowError,
  currentStage,
  diffDraft,
  draftTitle,
  isClosed,
  reduce,
  scopeRegions,
  slugify,
  validatePayload,
  type Action,
} from "@/lib/console/workflow";

const NOW = "2026-11-23T14:00:00Z";
const ctx = { seed: INCIDENTS, asOf: NOW };
const empty = { incidents: [], overrides: [] };

function run(state: ConsoleState, action: Action, now = NOW) {
  return reduce(state, action, now, INCIDENTS).state;
}

/** Editor saves and submits, Approver publishes. */
function publish(state: ConsoleState, payload: Payload, now = NOW, reason?: string) {
  let s = run({ ...state, role: "editor" }, { type: "save", payload, submit: true }, now);
  const id = s.drafts[0]!.id;
  s = run({ ...s, role: "approver" }, { type: "publish", draftId: id, reason, confirmed: Boolean(reason) }, now);
  return s;
}

const maintenance: MaintenancePayload = {
  kind: "maintenance",
  title: "UK vault storage engine upgrade",
  regions: ["uk"],
  components: ["vault-storage"],
  startsAt: "2026-11-27T02:00:00Z",
  endsAt: "2026-11-27T03:30:00Z",
  body: "We will upgrade the storage engine behind UK vaults. Reads and writes continue during the work.",
  customerImpact: "",
};

describe("console formatting helpers", () => {
  it("formats UTC times and converts datetime-local values", () => {
    expect(utcShort("2026-11-23T13:40:00Z")).toBe("23 Nov, 13:40 UTC");
    expect(toInputUtc("2026-11-26T07:00:00Z")).toBe("2026-11-26T07:00");
    expect(fromInputUtc("2026-11-26T07:00")).toBe("2026-11-26T07:00:00Z");
    expect(fromInputUtc("2026-11-26")).toBe("");
    expect(hoursLeft(new Date(Date.UTC(2026, 10, 24, 13)), Date.UTC(2026, 10, 23, 13))).toBe(24);
    expect(hoursLeft("2026-01-01T00:00:00Z", Date.UTC(2026, 10, 23))).toBe(0);
    expect(localLong("2026-11-26T07:00:00Z")).toMatch(/26/);
  });
});

describe("maintenance rules", () => {
  it("rejects missing, past, reversed and over-long windows with field errors", () => {
    const v = (p: Partial<MaintenancePayload>) => validatePayload({ ...maintenance, ...p }, empty, ctx);
    expect(v({ startsAt: "" }).startsAt).toMatch(/Enter a start/);
    expect(v({ endsAt: "" }).endsAt).toMatch(/Enter an end/);
    expect(v({ startsAt: "2026-11-20T02:00:00Z" }).startsAt).toMatch(/future/);
    expect(v({ endsAt: "2026-11-27T01:00:00Z" }).endsAt).toMatch(/after the start/);
    expect(v({ endsAt: "2026-11-27T15:00:00Z" }).endsAt).toMatch(/12 hours/);
    expect(v({ title: "", components: [], body: "short" })).toMatchObject({
      title: expect.any(String),
      components: expect.any(String),
      body: expect.any(String),
    });
    expect(v({ regions: [] }).regions).toMatch(/region/);
    expect(v({})).toEqual({});
  });

  it("publishes as scheduled, starts early on in_progress, and completes", () => {
    let s = publish(seedState(0), maintenance);
    const live = () => mergeIncidents(INCIDENTS, s.published.incidents).find((i) => i.title === maintenance.title)!;
    // The draft took DR-1041, so the published record gets the next number.
    expect(live().id).toBe("uk-vault-storage-engine-upgrade-1042");
    expect(currentStage(live(), NOW)).toBe("scheduled");
    expect(live().resolvedAt).toBe(maintenance.endsAt);

    const id = live().id;
    s = publish(
      s,
      {
        kind: "update",
        incidentId: id,
        stage: "in_progress",
        impact: "maintenance",
        body: "Work started early; reads and writes continue.",
      },
      NOW,
    );
    expect(live().startedAt).toBe(NOW);
    expect(currentStage(live(), NOW)).toBe("in_progress");

    const later = "2026-11-23T14:30:00Z";
    s = publish(
      s,
      { kind: "update", incidentId: id, stage: "completed", impact: "maintenance", body: "The upgrade is complete. No action needed." },
      later,
    );
    expect(live().resolvedAt).toBe(later);
    expect(isClosed(live(), later)).toBe(true);
    const errors = validatePayload(
      { kind: "update", incidentId: id, stage: "in_progress", impact: "maintenance", body: "Again" },
      s.published,
      {
        seed: INCIDENTS,
        asOf: later,
      },
    );
    expect(errors.stage).toMatch(/completed/);
  });

  it("keeps maintenance and incidents apart", () => {
    const e = validatePayload(
      { kind: "update", incidentId: "canada-kms-grant-rotation", stage: "in_progress", impact: "major", body: "Changing type." },
      empty,
      ctx,
    );
    expect(e.impact).toMatch(/Maintenance stays maintenance/);
    expect(
      validatePayload({ kind: "update", incidentId: "nope", stage: "monitoring", impact: "degraded", body: "x".repeat(20) }, empty, ctx)
        .stage,
    ).toMatch(/no longer exists/);
  });
});

describe("post-incident reports", () => {
  it("publishes a report on a resolved incident and shows the text diff", () => {
    const payload: Payload = {
      kind: "report",
      incidentId: "canada-snowflake-export-delay",
      customerImpact: "Audit events reached Snowflake up to 52 minutes late. None were lost.",
      summary: "Snowpipe throttling in the Canada region delayed loads.",
      rootCause: "Batches were sized for the old Snowpipe quota.",
      changes: ["Batch size now follows the account's quota.", "", "We alert on load lag per region."],
    };
    const diff = diffDraft(empty, { payload }, ctx);
    expect(diff.fields.map((f) => f.label)).toEqual(["Customer impact", "Summary", "Root cause", "What we changed"]);
    expect(diff.fields[1]!.before).toBeNull();
    expect(diff.cells).toEqual([]);

    const s = publish(seedState(0), payload);
    const inc = mergeIncidents(INCIDENTS, s.published.incidents).find((i) => i.id === "canada-snowflake-export-delay")!;
    expect(inc.report?.changes).toEqual(["Batch size now follows the account's quota.", "We alert on load lag per region."]);
  });

  it("requires every section", () => {
    const e = validatePayload(
      { kind: "report", incidentId: "eu-detokenize-latency", customerImpact: "", summary: "", rootCause: "", changes: [" "] },
      empty,
      ctx,
    );
    expect(Object.keys(e).sort()).toEqual(["changes", "customerImpact", "rootCause", "summary"]);
  });
});

describe("draft lifecycle edges", () => {
  it("discards drafts, locks submitted ones and refuses unknown or wrong-state drafts", () => {
    let s = run({ ...seedState(0), role: "editor" }, { type: "save", payload: { ...maintenance } });
    const id = s.drafts[0]!.id;
    const expectCode = (fn: () => unknown, code: string) => {
      try {
        fn();
        throw new Error("expected an error");
      } catch (e) {
        expect(e).toBeInstanceOf(WorkflowError);
        expect((e as WorkflowError).code).toBe(code);
      }
    };
    expectCode(() => run(s, { type: "submit", draftId: "DR-9999" }), "not_found");
    expectCode(() => run(s, { type: "save", draftId: "DR-1040", payload: maintenance }), "state");
    expectCode(() => run(s, { type: "discard", draftId: "DR-1040" }), "state");
    expectCode(() => run(s, { type: "submit", draftId: "DR-1040" }), "state");
    expectCode(() => run({ ...s, role: "approver" }, { type: "return", draftId: id, comment: "Fix it please" }), "state");
    expectCode(() => run({ ...s, role: "approver" }, { type: "discard", draftId: id }), "forbidden");
    expectCode(() => run({ ...s, role: "approver" }, { type: "submit", draftId: id }), "forbidden");
    expectCode(() => run({ ...s, role: "editor" }, { type: "return", draftId: "DR-1040", comment: "Fix it please" }), "forbidden");

    s = run(s, { type: "discard", draftId: id });
    expect(s.drafts.map((d) => d.id)).toEqual(["DR-1040"]);
    expect(s.audit.at(-1)!.action).toBe("draft.discarded");
  });

  it("refuses to submit a draft that stopped being valid", () => {
    // A status change that matches the current state is invalid; save it while it still changes something, then make it stale.
    const payload: Payload = { kind: "status", changes: [{ component: "sdks", region: "global", status: "degraded" }], note: "" };
    let s = run({ ...seedState(0), role: "editor" }, { type: "save", payload });
    const stale = s.drafts[0]!.id;
    s = publish(s, payload);
    expect(() => run({ ...s, role: "editor" }, { type: "submit", draftId: stale })).toThrow(/already show this status/);
  });

  it("resets to a given seed and records it", () => {
    const fresh = seedState(5);
    const s = run({ ...seedState(0), role: "approver" }, { type: "reset", clockStart: 5, seedState: fresh }, AS_OF);
    expect(s.role).toBe("approver");
    expect(s.clockStart).toBe(5);
    expect(s.audit.at(-1)).toMatchObject({ action: "demo.reset", actor: "approver" });
  });
});

describe("labels and scoping", () => {
  it("names drafts of every kind", () => {
    const incs = INCIDENTS;
    expect(draftTitle({ ...maintenance, title: "  " }, incs)).toBe("Untitled");
    expect(
      draftTitle({ kind: "update", incidentId: "eu-detokenize-latency", stage: "monitoring", impact: "partial", body: "" }, incs),
    ).toBe("Monitoring: Elevated detokenize latency in the EU region");
    expect(draftTitle({ kind: "report", incidentId: "x", customerImpact: "", summary: "", rootCause: "", changes: [] }, incs)).toBe(
      "Report: x",
    );
    expect(
      draftTitle(
        {
          kind: "status",
          note: "",
          changes: [
            { component: "apis", region: "us", status: "degraded" },
            { component: "proxy", region: "eu", status: "partial" },
            { component: "sdks", region: "global", status: "partial" },
          ],
        },
        incs,
      ),
    ).toBe("3 components in 3 regions: mixed");
    expect(Object.keys(KIND_LABEL)).toHaveLength(5);
  });

  it("adds global only for global components and slugs titles safely", () => {
    expect(scopeRegions(["eu"], ["sdks"])).toEqual(["global"]);
    expect(scopeRegions(["eu", "global"], ["detokenize-api", "dashboard"])).toEqual(["eu", "global"]);
    expect(slugify("  EU: 503s on /v1/detokenize!  ")).toBe("eu-503s-on-v1-detokenize");
    expect(slugify("!!!")).toBe("incident");
  });

  it("maintenance diff lists the window and needs no reason", () => {
    const diff = diffDraft(empty, { payload: maintenance }, ctx);
    expect(diff.fields.find((f) => f.label === "Window")?.after).toBe("2026-11-27 02:00 UTC to 2026-11-27 03:30 UTC");
    expect(diff.requiresReason).toBe(false);
  });
});
