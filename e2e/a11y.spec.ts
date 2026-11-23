import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")) }));
}

for (const path of ["/", "/incidents/eu-detokenize-latency"]) {
  test(`public page ${path} has no serious or critical axe violations`, async ({ page }) => {
    await page.goto(path);
    expect(await seriousViolations(page)).toEqual([]);
  });
}

test("console sign-in has no serious or critical axe violations", async ({ page }) => {
  await page.goto("/console");
  expect(await seriousViolations(page)).toEqual([]);
});

for (const path of [
  "/console",
  "/console/incidents/new",
  "/console/approvals",
  "/console/drafts/DR-1040",
  "/console/audit",
  "/console/preview",
]) {
  test(`console ${path} has no serious or critical axe violations`, async ({ page }) => {
    await signIn(page, path.includes("drafts") ? "Approver" : "Editor");
    await page.goto(path);
    expect(await seriousViolations(page)).toEqual([]);
  });
}
