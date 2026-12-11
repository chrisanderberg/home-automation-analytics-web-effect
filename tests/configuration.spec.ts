import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function create(page: Page, kind: string, id: string, name: string, description: string) {
  await page.getByRole("button", { name: `Add ${kind}`, exact: true }).click();
  const form = page.getByRole("form", { name: `Create ${kind}`, exact: true });
  await form.getByLabel("Identifier").fill(id);
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Description").fill(description);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(description, { exact: true })).toBeVisible();
}

test("configures warming and dimming independently from home", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const warmingName = `Warming ${suffix}`;
  await page.goto("/");
  await create(page, "control", `warming-${suffix}`, warmingName, "Switch the lights to warm white.");
  await create(page, "model", "sunset", "Sunset", "Switch at local sunset.");
  await create(page, "condition", "weekend", "Weekend", "Saturday or Sunday.");
  await create(page, "evaluation variant", "strict", "Strict", "Count a manual override within 30 minutes.");

  await create(page, "control", `dimming-${suffix}`, `Dimming ${suffix}`, "Reduce light intensity.");
  await create(page, "model", "sunset", "Dusk dimming", "Dim to 30 percent at sunset.");
  await create(page, "condition", "occupied", "Occupied", "Someone is home.");
  await create(page, "evaluation variant", "baseline", "Baseline", "Count any manual override.");

  await page.getByRole("button", { name: "Edit model Dusk dimming" }).click();
  const editor = page.getByRole("form", { name: "Edit model", exact: true });
  await editor.getByLabel("Description").fill("Dim to 30 percent when the sun sets.");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByText("Dim to 30 percent when the sun sets.", { exact: true })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: warmingName, exact: true }).click();
  for (const label of ["Sunset", "Weekend", "Strict"]) {
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
  }
  for (const label of ["Dusk dimming", "Occupied", "Baseline"]) {
    await expect(page.getByRole("heading", { name: label, exact: true })).toHaveCount(0);
  }
});

test("shows the HTTP status for a non-JSON load failure", async ({ page }) => {
  await page.route("**/controls", (route) => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText("Request failed (503).");
});
