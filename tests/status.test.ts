import { describe, expect, it } from "vitest";
import {
  componentDays,
  componentStatusForView,
  currentStatus,
  dayRange,
  formatUptime,
  groupStatus,
  isActive,
  isUpcomingMaintenance,
  joinList,
  mergeDays,
  overallStatus,
  regionsAt,
  uptimeOf,
  worst,
} from "@/lib/status";
import { buildView } from "@/lib/view";
import { INCIDENTS, AS_OF } from "@/data/incidents";
import { COMPONENTS } from "@/data/components";
import { regionLabel } from "@/data/regions";
import { latencyFor } from "@/data/latency";
import { barGradient } from "@/lib/bar";
import type { Component, Incident, RegionId } from "@/lib/types";

const NOW = "2026-03-10T12:00:00Z";
const REGIONS: RegionId[] = ["us", "eu", "uk", "canada", "apac"];

const tokenize: Component = { id: "tok", name: "Tokenize API", group: "capture", scope: "regional", description: "" };
const dashboard: Component = { id: "dash", name: "Dashboard", group: "developer", scope: "global", description: "" };

function incident(partial: Partial<Incident> & Pick<Incident, "id" | "impact" | "startedAt">): Incident {
  return {
    title: partial.id,
    regions: ["eu"],
    components: ["tok"],
    updates: [],
    customerImpact: "",
    ...partial,
  };
}

describe("worst", () => {
  it("returns operational for nothing", () => {
    expect(worst([])).toBe("operational");
  });
  it("orders maintenance below any failure", () => {
    expect(worst(["maintenance", "degraded"])).toBe("degraded");
    expect(worst(["operational", "maintenance"])).toBe("maintenance");
    expect(worst(["partial", "major", "degraded"])).toBe("major");
  });
});

describe("dayRange", () => {
  it("ends on the day that contains asOf and is oldest first", () => {
    const days = dayRange(NOW, 90);
    expect(days).toHaveLength(90);
    expect(days[89]).toBe("2026-03-10");
    expect(days[0]).toBe("2025-12-11");
  });
});

describe("componentDays and uptime", () => {
  it("is 100% with no incidents", () => {
    const days = componentDays("tok", "eu", [], NOW);
    expect(days.every((d) => d.status === "operational" && d.uptime === 1)).toBe(true);
    expect(uptimeOf(days)).toBe(1);
    expect(formatUptime(uptimeOf(days))).toBe("100%");
  });

  it("counts a major outage fully and a partial outage at 30%", () => {
    const major = incident({ id: "m", impact: "major", startedAt: "2026-03-01T10:00:00Z", resolvedAt: "2026-03-01T11:12:00Z" });
    const partial = incident({ id: "p", impact: "partial", startedAt: "2026-03-02T10:00:00Z", resolvedAt: "2026-03-02T12:24:00Z" });
    const days = componentDays("tok", "eu", [major, partial], NOW);
    const d1 = days.find((d) => d.date === "2026-03-01")!;
    const d2 = days.find((d) => d.date === "2026-03-02")!;
    expect(d1.status).toBe("major");
    expect(d1.uptime).toBeCloseTo(1 - 72 / 1440, 10); // 95%
    expect(d1.incidentIds).toEqual(["m"]);
    expect(d2.status).toBe("partial");
    expect(d2.uptime).toBeCloseTo(1 - (144 * 0.3) / 1440, 10); // 97%
  });

  it("shows degraded and maintenance days without counting them as downtime", () => {
    const degraded = incident({ id: "d", impact: "degraded", startedAt: "2026-03-03T00:00:00Z", resolvedAt: "2026-03-03T06:00:00Z" });
    const maint = incident({ id: "mt", impact: "maintenance", startedAt: "2026-03-04T02:00:00Z", resolvedAt: "2026-03-04T03:00:00Z" });
    const days = componentDays("tok", "eu", [degraded, maint], NOW);
    expect(days.find((d) => d.date === "2026-03-03")).toMatchObject({ status: "degraded", uptime: 1 });
    expect(days.find((d) => d.date === "2026-03-04")).toMatchObject({ status: "maintenance", uptime: 1 });
  });

  it("splits an incident that crosses midnight across both days", () => {
    const inc = incident({ id: "x", impact: "major", startedAt: "2026-03-05T23:30:00Z", resolvedAt: "2026-03-06T00:30:00Z" });
    const days = componentDays("tok", "eu", [inc], NOW);
    expect(days.find((d) => d.date === "2026-03-05")!.uptime).toBeCloseTo(1 - 30 / 1440, 10);
    expect(days.find((d) => d.date === "2026-03-06")!.uptime).toBeCloseTo(1 - 30 / 1440, 10);
  });

  it("measures today only up to now, so an open outage is not diluted", () => {
    const open = incident({ id: "o", impact: "major", startedAt: "2026-03-10T06:00:00Z" });
    const today = componentDays("tok", "eu", [open], NOW).at(-1)!;
    // 6 of the 12 elapsed hours were down.
    expect(today.uptime).toBeCloseTo(0.5, 10);
  });

  it("ignores incidents in other regions and on other components", () => {
    const elsewhere = incident({ id: "e", impact: "major", regions: ["us"], startedAt: "2026-03-01T00:00:00Z", resolvedAt: "2026-03-01T02:00:00Z" });
    const other = incident({ id: "c", impact: "major", components: ["detok"], startedAt: "2026-03-01T00:00:00Z", resolvedAt: "2026-03-01T02:00:00Z" });
    expect(uptimeOf(componentDays("tok", "eu", [elsewhere, other], NOW))).toBe(1);
  });

  it("never rounds a dip up to 100%", () => {
    expect(formatUptime(0.9999999)).toBe("99.999%");
    expect(formatUptime(0.99982)).toBe("99.982%");
  });
});

describe("mergeDays (all-regions bar)", () => {
  it("takes the worst status and the mean uptime across regions", () => {
    const inc = incident({ id: "m", impact: "major", regions: ["eu"], startedAt: "2026-03-01T00:00:00Z", resolvedAt: "2026-03-01T12:00:00Z" });
    const merged = mergeDays(REGIONS.map((r) => componentDays("tok", r, [inc], NOW)));
    const day = merged.find((d) => d.date === "2026-03-01")!;
    expect(day.status).toBe("major");
    expect(day.uptime).toBeCloseTo((4 + 0.5) / 5, 10);
    expect(day.incidentIds).toEqual(["m"]);
  });
});

describe("current status rollup", () => {
  const euMajor = incident({ id: "eu", impact: "major", regions: ["eu"], startedAt: "2026-03-10T11:00:00Z" });
  const resolved = incident({ id: "old", impact: "major", regions: ["us"], startedAt: "2026-03-09T11:00:00Z", resolvedAt: "2026-03-09T12:00:00Z" });
  const future = incident({ id: "f", impact: "maintenance", regions: ["uk"], startedAt: "2026-03-12T02:00:00Z", resolvedAt: "2026-03-12T03:00:00Z" });
  const all = [euMajor, resolved, future];

  it("only open incidents set current state", () => {
    expect(isActive(euMajor, NOW)).toBe(true);
    expect(isActive(resolved, NOW)).toBe(false);
    expect(isActive(future, NOW)).toBe(false);
    expect(isUpcomingMaintenance(future, NOW)).toBe(true);
    expect(currentStatus("tok", "us", all, NOW)).toBe("operational");
    expect(currentStatus("tok", "uk", all, NOW)).toBe("operational");
  });

  it("filters by region: EU sees the outage, US does not", () => {
    expect(componentStatusForView(tokenize, "eu", all, NOW, REGIONS)).toBe("major");
    expect(componentStatusForView(tokenize, "us", all, NOW, REGIONS)).toBe("operational");
  });

  it("rolls a one-region major outage up to partial across all regions", () => {
    expect(componentStatusForView(tokenize, "all", all, NOW, REGIONS)).toBe("partial");
  });

  it("keeps major across all regions when every region is down", () => {
    const everywhere = incident({ id: "all", impact: "major", regions: REGIONS, startedAt: "2026-03-10T11:00:00Z" });
    expect(componentStatusForView(tokenize, "all", [everywhere], NOW, REGIONS)).toBe("major");
  });

  it("global components ignore the region filter", () => {
    const dash = incident({ id: "d", impact: "degraded", regions: ["global"], components: ["dash"], startedAt: "2026-03-10T10:00:00Z" });
    expect(componentStatusForView(dashboard, "eu", [dash], NOW, REGIONS)).toBe("degraded");
    expect(componentStatusForView(dashboard, "apac", [dash], NOW, REGIONS)).toBe("degraded");
  });

  it("group takes its worst component, overall takes its worst group", () => {
    expect(groupStatus(["operational", "degraded", "operational"])).toBe("degraded");
    const o = overallStatus(["operational", "partial", "degraded"], ["eu"], regionLabel);
    expect(o).toEqual({ status: "partial", headline: "Partial outage in EU" });
    expect(overallStatus(["operational"], [], regionLabel).headline).toBe("All systems operational");
  });

  it("names every affected region, including major outages rolled up to partial", () => {
    expect(regionsAt("partial", [tokenize], all, NOW, REGIONS)).toEqual(["eu"]);
    expect(joinList(["US", "EU", "UK"])).toBe("US, EU and UK");
  });
});

describe("sample dataset", () => {
  it("every incident points at real components", () => {
    const ids = new Set(COMPONENTS.map((c) => c.id));
    for (const inc of INCIDENTS) for (const c of inc.components) expect(ids.has(c), `${inc.id}: ${c}`).toBe(true);
  });

  it("incident updates are newest first and timestamps parse", () => {
    for (const inc of INCIDENTS) {
      const times = inc.updates.map((u) => Date.parse(u.at));
      expect(times.every((t) => !Number.isNaN(t))).toBe(true);
      expect([...times].sort((a, b) => b - a)).toEqual(times);
    }
  });

  it("the EU detokenize incident shows on EU bars only", () => {
    const eu = buildView("eu").groups.flatMap((g) => g.components).find((c) => c.component.id === "detokenize-api")!;
    const us = buildView("us").groups.flatMap((g) => g.components).find((c) => c.component.id === "detokenize-api")!;
    const euDay = eu.days.find((d) => d.date === "2026-11-04")!;
    const usDay = us.days.find((d) => d.date === "2026-11-04")!;
    expect(euDay.incidentIds).toContain("eu-detokenize-latency");
    expect(euDay.status).toBe("partial");
    expect(usDay.status).toBe("operational");
  });

  it("the overview reflects the open APAC incident and nothing else", () => {
    expect(buildView("all").overall.headline).toBe("Degraded performance in APAC");
    expect(buildView("apac").overall.headline).toBe("Degraded performance in APAC");
    expect(buildView("eu").overall).toEqual({ status: "operational", headline: "All systems operational" });
    expect(buildView("canada").upcoming.map((i) => i.id)).toEqual(["canada-kms-grant-rotation"]);
    expect(buildView("eu").upcoming).toHaveLength(0);
  });

  it("is deterministic", () => {
    expect(latencyFor("eu", "detokenize")).toEqual(latencyFor("eu", "detokenize"));
    expect(buildView("all", INCIDENTS, AS_OF)).toEqual(buildView("all", INCIDENTS, AS_OF));
  });
});

describe("barGradient", () => {
  it("merges runs of the same state into one pair of stops", () => {
    const d = (status: "operational" | "major") => ({ date: "", status, uptime: 1, incidentIds: [] });
    const g = barGradient([d("operational"), d("operational"), d("major"), d("operational")]);
    expect(g).toBe(
      "linear-gradient(90deg, var(--f-operational) 0.0000%, var(--f-operational) 50.0000%, var(--f-major) 50.0000%, var(--f-major) 75.0000%, var(--f-operational) 75.0000%, var(--f-operational) 100.0000%)",
    );
  });
});
