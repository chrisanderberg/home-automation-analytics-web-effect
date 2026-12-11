import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("ranks the selected variant exactly and retains the full grid when switching variants", async ({ page, request }) => {
  const id = `single-variant-${randomUUID()}`;
  const path = `/controls/${id}`;
  expect((await request.post("/controls", { data: { id } })).status()).toBe(201);
  for (const [collection, names] of Object.entries({
    models: ["fixed", "sunset", "sundial", "untried"],
    conditions: ["evening", "occupied", "untried"],
    variants: ["before", "after"],
  })) {
    for (const name of names) {
      expect((await request.post(`${path}/${collection}`, { data: { id: name } })).status()).toBe(201);
    }
  }

  const observations = [
    ["fixed", "evening", "before", 100n, 100n, 1n, 3n],
    ["sunset", "evening", "before", 200n, 100n, 2n, 3n],
    // The 64-bit durations differ by one above 2^53. The score displays as 75.00%.
    ["sundial", "evening", "before", 9007199254740992n, 9007199254740993n, 1n, 3n],
    ["fixed", "occupied", "before", 100n, 100n, 0n, 1n],
    ["sunset", "occupied", "before", 0n, 100n, 1n, 1n],
    ["sundial", "occupied", "before", 100n, 0n, 1n, 1n],
    ["fixed", "occupied", "after", 100n, 100n, 0n, 0n],
    ["sunset", "evening", "after", 100n, 100n, 3n, 0n],
  ] as const;
  for (const [i, [model, condition, variant, a, u, out, into]] of observations.entries()) {
    const result = await request.post(`${path}/observations`, {
      headers: { "Idempotency-Key": String(i), "Content-Type": "application/json" },
      data: `{"model":"${model}","condition":"${condition}","variant":"${variant}","acceptable_holding_ms":${a},"unacceptable_holding_ms":${u},"acceptable_to_unacceptable_transitions":${out},"unacceptable_to_acceptable_transitions":${into}}`,
    });
    expect(result.status()).toBe(204);
  }

  await page.goto("/");
  await page.getByRole("navigation", { name: "Controls" }).getByRole("link", { name: id }).click();
  await page.getByRole("link", { name: "Rank within one variant" }).click();
  const variant = page.getByLabel("Evaluation variant");
  await variant.selectOption("before");

  const grid = page.getByRole("table", { name: "Model ranks by condition" });
  const cell = (model: string, column: number) =>
    grid.getByRole("row").filter({ has: page.getByRole("rowheader", { name: model, exact: true }) })
      .getByRole("cell").nth(column);

  await expect(grid.getByRole("columnheader")).toHaveText(["Model", "evening", "occupied", "untried"]);
  await expect(grid.getByRole("rowheader")).toHaveText(["fixed", "sundial", "sunset", "untried"]);
  const fixed = cell("fixed", 0).getByRole("button", { name: "Rank 2", exact: true });
  const sunset = cell("sunset", 0).getByRole("button", { name: "Rank 2", exact: true });
  await expect(fixed).toBeVisible();
  await expect(sunset).toBeVisible();
  await expect(cell("sundial", 0).getByRole("button", { name: "Rank 4", exact: true }))
    .toHaveCSS("background-color", "rgb(238, 154, 155)");
  await expect(cell("fixed", 1).getByRole("button", { name: "Rank 1, warning" }))
    .toHaveCSS("background-color", "rgb(159, 214, 167)");
  // The tie occupies positions 2–3 of 4, so it uses the middle color.
  await expect(fixed).toHaveCSS("background-color", "rgb(250, 222, 126)");
  await expect(sunset).toHaveCSS("background-color", "rgb(250, 222, 126)");
  await expect(page.getByText("Best rank")).toBeVisible();
  await expect(page.getByText("Worst rank")).toBeVisible();
  await expect(cell("untried", 0)).toHaveText("No observations");

  const evidence = page.getByRole("region", { name: "Selected evidence" });
  await fixed.click();
  for (const value of ["50.00%", "75.00%", "No diagnostics"]) {
    await expect(evidence.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(evidence.getByText("100 ms", { exact: true })).toHaveCount(2);
  await expect(evidence.getByText("1", { exact: true })).toBeVisible();
  await expect(evidence.getByText("3", { exact: true })).toBeVisible();
  await cell("sundial", 0).getByRole("button").click();
  await expect(evidence.getByText("75.00%", { exact: true })).toBeVisible();
  await expect(evidence.getByText("9007199254740993 ms", { exact: true })).toBeVisible();

  for (const [model, column, button, diagnostic] of [
    ["fixed", 1, "Rank 1, warning", "Only one transition direction observed."],
    ["sunset", 1, "Unrankable", "Zero acceptable holding duration."],
    ["sundial", 1, "Unrankable", "Zero unacceptable holding duration."],
  ] as const) {
    await cell(model, column).getByRole("button", { name: button }).click();
    await expect(evidence.getByText(diagnostic)).toBeVisible();
  }

  await variant.selectOption("after");
  await expect(grid.getByRole("columnheader")).toHaveText(["Model", "evening", "occupied", "untried"]);
  await expect(grid.getByRole("rowheader")).toHaveText(["fixed", "sundial", "sunset", "untried"]);
  await expect(evidence).toHaveCount(0);
  await expect(cell("fixed", 0)).toHaveText("No observations");
  await expect(cell("sunset", 0).getByRole("button", { name: "Rank 1, warning" })).toBeVisible();
  await cell("fixed", 1).getByRole("button", { name: "Unrankable" }).click();
  await expect(evidence.getByText("No user-initiated transitions.")).toBeVisible();
});

test("shows the configured axis when the other axis is empty", async ({ page, request }) => {
  for (const [collection, name, role] of [
    ["models", "sunset", "rowheader"],
    ["conditions", "occupied", "columnheader"],
  ] as const) {
    const id = `one-axis-${randomUUID()}`;
    const path = `/controls/${id}`;
    expect((await request.post("/controls", { data: { id } })).status()).toBe(201);
    expect((await request.post(`${path}/${collection}`, { data: { id: name } })).status()).toBe(201);
    expect((await request.post(`${path}/variants`, { data: { id: "before" } })).status()).toBe(201);

    await page.goto(`/?control=${id}&report=rank`);
    await expect(page.getByRole(role, { name, exact: true })).toBeVisible();
  }
});
