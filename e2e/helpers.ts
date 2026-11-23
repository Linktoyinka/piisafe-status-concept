import { expect, type Page } from "@playwright/test";

export type Role = "Editor" | "Approver";

/** Signs in from the console's demo role chooser (a plain form post). */
export async function signIn(page: Page, role: Role, path = "/console") {
  await page.goto(path);
  await page.getByRole("radio", { name: role === "Editor" ? /^Editor/ : /^Approver/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(`Signed in as ${role}`)).toBeVisible();
}

export async function switchRole(page: Page, to: Role) {
  await page.getByRole("button", { name: `Switch to ${to}` }).click();
  await expect(page.getByText(`Signed in as ${to}`)).toBeVisible();
}

/** Fills the new incident form for an EU detokenize incident. */
export async function draftEuIncident(page: Page, title = "Elevated detokenize errors in the EU region") {
  await page.goto("/console/incidents/new");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("checkbox", { name: "EU", exact: true }).check();
  await page.getByRole("checkbox", { name: /^Detokenize API/ }).check();
  await page
    .getByLabel("Message to customers")
    .fill("Some detokenize calls in the EU region are returning 503. Tokenization is not affected. We are investigating.");
}
