import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("finds and switches reports for a selected control without observations", async ({ page, request }) => {
  const id = `report-navigation-${randomUUID()}`;
  const control = { id, name: id };
  const created = await request.post("/controls", { data: control });
  expect(created.status()).toBe(201);

  await page.goto("/");
  const controls = page.getByRole("navigation", { name: "Controls" });
  const selected = controls.getByRole("link", { name: control.name, exact: true });
  await selected.click();

  const reports = page.getByRole("navigation", { name: "Reports" });
  const single = reports.getByRole("link", { name: "Rank within one variant" });
  const comparison = reports.getByRole("link", { name: "Compare two variants" });
  await expect(single).toBeVisible();
  await expect(comparison).toBeVisible();

  for (const [link, title] of [
    [single, "Rank within one variant"],
    [comparison, "Compare two variants"],
    [single, "Rank within one variant"],
  ] as const) {
    await link.click();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(selected).toHaveAttribute("aria-current", "page");
    await expect(link).toHaveAttribute("aria-current", "page");
  }

  await reports.getByRole("link", { name: "Configuration" }).click();
  await expect(page.getByRole("heading", { name: "Experiment configuration" })).toBeVisible();
  await expect(selected).toHaveAttribute("aria-current", "page");
});
