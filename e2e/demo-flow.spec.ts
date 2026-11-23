import { expect, test } from "@playwright/test";
import { draftEuIncident, signIn, switchRole } from "./helpers";

test("Editor drafts an EU incident, Approver reviews the diff and publishes, the preview shows it", async ({ page }) => {
  await signIn(page, "Editor");
  await draftEuIncident(page);

  // The live preview uses the public components.
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByText("Partial outage in EU")).toBeVisible();

  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page).toHaveURL(/\/console\/drafts\/DR-\d+$/);
  await expect(page.getByText(/Submitted by Editor/)).toBeVisible();

  await switchRole(page, "Approver");
  await expect(page.getByRole("heading", { name: "Public page headline" })).toBeVisible();
  const cells = page.getByRole("table", { name: "Component status before and after publishing" });
  await expect(cells.getByRole("rowheader", { name: "Detokenize API" })).toBeVisible();
  await expect(page.locator("ins.d-ins", { hasText: "Elevated detokenize errors in the EU region" })).toBeVisible();

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const done = page.getByRole("status").filter({ hasText: "Published to your sandbox" });
  await expect(done).toBeVisible();
  await expect(done).toBeFocused();

  await page.goto("/console/preview");
  await expect(page.locator("#overall")).toHaveText(/Partial outage in EU/);
  await expect(page.getByRole("link", { name: "Elevated detokenize errors in the EU region" })).toBeVisible();

  const json = (await (await page.request.get("/console/preview/status.json")).json()) as { regions: { eu: { status: string } } };
  expect(json.regions.eu.status).toBe("partial");

  // The real public page is untouched.
  await page.goto("/");
  await expect(page.locator("#overall")).toHaveText(/Degraded performance in APAC/);

  await page.goto("/console/audit");
  await expect(page.getByText("Hash chain verified", { exact: true })).toBeVisible();
  await expect(page.getByText("Published to the public page: Elevated detokenize errors in the EU region")).toBeVisible();
});

test("an Editor cannot publish, in the UI or through the API", async ({ page }) => {
  await signIn(page, "Editor");
  await page.goto("/console/drafts/DR-1040");
  await expect(page.getByText(/Waiting for an Approver/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);

  const res = await page.request.post("/api/console/actions", {
    data: { type: "publish", draftId: "DR-1040" },
    headers: { origin: "http://localhost:3211" },
  });
  expect(res.status()).toBe(403);
});

test("a major outage needs a stated reason and confirmation", async ({ page }) => {
  await signIn(page, "Editor");
  await page.goto("/console/status?component=vault-storage");
  await page.getByRole("checkbox", { name: "UK", exact: true }).check();
  await page.getByRole("radio", { name: "Major outage" }).check();
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page).toHaveURL(/\/console\/drafts\/DR-\d+$/);

  await switchRole(page, "Approver");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Publish a major outage" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Reason")).toBeFocused();
  await dialog.getByRole("button", { name: "Publish major outage" }).click();
  await expect(dialog.getByText(/State why this is a major outage/)).toBeVisible();
  await dialog.getByLabel("Reason").fill("UK vault reads failing in two of three AZs; customers see 503.");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Publish major outage" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Published" })).toBeVisible();
});

test("reset gives a fresh sandbox from the sample data", async ({ page }) => {
  await signIn(page, "Editor");
  await draftEuIncident(page, "Draft that should disappear on reset");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/console\/drafts\/DR-\d+$/);

  await page.goto("/console");
  await expect(page.getByText("Draft that should disappear on reset")).toBeVisible();
  await page.getByRole("button", { name: "Reset sandbox" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Reset this sandbox?" });
  await dialog.getByRole("button", { name: "Reset sandbox" }).click();
  await expect(page.getByText("Signed in as Editor")).toBeVisible();
  await expect(page.getByText("Draft that should disappear on reset")).toHaveCount(0);
  await expect(page.getByText("DR-1040")).toBeVisible();
});

test("two visitors get separate sandboxes", async ({ browser }) => {
  const a = await browser.newPage();
  const b = await browser.newPage();
  await signIn(a, "Editor");
  await draftEuIncident(a, "Only visible in sandbox A");
  await a.getByRole("button", { name: "Save draft" }).click();
  await expect(a).toHaveURL(/\/console\/drafts\/DR-\d+$/);
  const draftPath = new URL(a.url()).pathname;

  await signIn(b, "Approver");
  const res = await b.goto(draftPath);
  expect(res?.status()).toBe(404);
  await a.close();
  await b.close();
});
