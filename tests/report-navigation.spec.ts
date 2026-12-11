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

test("identifies duplicate names by ID across configuration and both reports", async ({ page, request }) => {
  const prefix = `duplicate-${randomUUID()}`;
  const controlId = `${prefix}-a`;
  const controlName = `Lights ${prefix}`;
  const path = `/controls/${controlId}`;
  const create = async (collection: string, id: string, name: string) => {
    expect((await request.post(collection, { data: { id, name } })).status()).toBe(201);
  };
  for (const suffix of ["a", "b"]) {
    await create("/controls", `${prefix}-${suffix}`, controlName);
    await create(`${path}/models`, `model-${suffix}`, "Clock");
    await create(`${path}/conditions`, `condition-${suffix}`, "Clear");
    await create(`${path}/variants`, `variant-${suffix}`, "Active");
  }
  for (const variant of ["variant-a", "variant-b"]) {
    expect((await request.post(`${path}/observations`, { data: {
      model: "model-a",
      condition: "condition-b",
      variant,
      acceptable_holding_ms: 100,
      unacceptable_holding_ms: 100,
      acceptable_to_unacceptable_transitions: 1,
      unacceptable_to_acceptable_transitions: 1,
    } })).status()).toBe(204);
  }

  await page.goto("/");
  const controls = page.getByRole("navigation", { name: "Controls" });
  const selected = `${controlName} (${controlId})`;
  await expect(controls.getByRole("link", { name: `${controlName} (${prefix}-b)`, exact: true })).toBeVisible();
  await controls.getByRole("link", { name: selected, exact: true }).click();
  const controlHeading = page.getByRole("heading", { name: selected, exact: true });
  await expect(controlHeading).toBeVisible();
  for (const label of ["model Clock (model-a)", "condition Clear (condition-b)", "evaluation variant Active (variant-a)"]) {
    await expect(page.getByRole("button", { name: `Edit ${label}`, exact: true })).toBeVisible();
  }

  await page.getByRole("link", { name: "Rank within one variant" }).click();
  await expect(controlHeading).toBeVisible();
  await page.getByLabel("Evaluation variant").selectOption({ label: "Active (variant-b)" });
  const grid = page.getByRole("table", { name: "Model ranks by condition" });
  await expect(grid.getByRole("columnheader")).toHaveText(["Model", "Clear (condition-a)", "Clear (condition-b)"]);
  await expect(grid.getByRole("rowheader")).toHaveText(["Clock (model-a)", "Clock (model-b)"]);
  await grid.getByRole("button", { name: "Rank 1" }).click();
  const pair = "Clock (model-a) / Clear (condition-b)";
  await expect(page.getByRole("heading", { name: pair, exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Compare two variants" }).click();
  await expect(controlHeading).toBeVisible();
  await page.getByLabel("Before", { exact: true }).selectOption({ label: "Active (variant-a)" });
  await page.getByLabel("After", { exact: true }).selectOption({ label: "Active (variant-b)" });
  await page.getByRole("button", { name: `Inspect ${pair}`, exact: true }).click();
  await expect(page.getByRole("region", { name: `Evidence for ${pair}`, exact: true })).toBeVisible();
});
