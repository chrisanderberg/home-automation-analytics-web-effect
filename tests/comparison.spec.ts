import { randomUUID } from "node:crypto";
import { test as apiTest, type APIRequestContext } from "@playwright/test";
import { expect, test } from "./browser-test.ts";

async function configure(request: APIRequestContext, models: string[]) {
  const id = `comparison-${randomUUID()}`;
  const path = `/controls/${id}`;
  expect((await request.post("/controls", { data: { id } })).status()).toBe(201);
  for (const [collection, identifiers] of Object.entries({
    models, conditions: ["day"], variants: ["a", "b", "empty"],
  })) {
    for (const identifier of identifiers) {
      expect((await request.post(`${path}/${collection}`, { data: { id: identifier } })).status()).toBe(201);
    }
  }
  return { id, path };
}

async function observe(
  request: APIRequestContext, path: string, model: string, variant: string,
  [acceptable, unacceptable, au, ua]: readonly [number, number, number, number],
) {
  expect((await request.post(`${path}/observations`, {
    headers: { "Idempotency-Key": `${variant}-${model}` },
    data: {
      model, variant, condition: "day",
      acceptable_holding_ms: acceptable, unacceptable_holding_ms: unacceptable,
      acceptable_to_unacceptable_transitions: au, unacceptable_to_acceptable_transitions: ua,
    },
  })).status()).toBe(204);
}

apiTest("comparison API ranks exact ratios over the shared population", { tag: "@api" }, async ({ request }) => {
  const { path } = await configure(request, ["A", "B", "top", "extra", "invalid"]);
  const trillion = 1_000_000_000_000;
  await observe(request, path, "A", "a", [1, 1, trillion, trillion]);
  await observe(request, path, "A", "b", [1, 1, trillion, trillion + 1]);
  await observe(request, path, "B", "a", [1, 1, trillion, trillion + 1]);
  await observe(request, path, "B", "b", [1, 1, trillion, trillion]);
  await observe(request, path, "top", "a", [1, 1, 0, 1]);
  await observe(request, path, "top", "b", [1, 1, 0, 1]);
  await observe(request, path, "extra", "a", [1, 1, 0, 1]);
  await observe(request, path, "invalid", "a", [0, 1, 0, 0]);
  await observe(request, path, "invalid", "b", [1, 1, 1, 1]);

  const report = await request.get(`${path}/comparison?before=a&after=b`);
  expect(report.status()).toBe(200);
  const { compared, excluded } = await report.json();
  expect(compared).toMatchObject([
    { model: "top", before: { rank: 1, reasons: ["only one transition direction observed"] }, after: { rank: 1 }, rankChange: 0 },
    { model: "A", before: { rank: 3, stationary: "50.000000" }, after: { rank: 2, stationary: "50.000000" }, rankChange: -1, stationaryChange: "0.000000" },
    { model: "B", before: { rank: 2 }, after: { rank: 3 }, rankChange: 1 },
  ]);
  expect(excluded).toMatchObject([
    { model: "extra", before: { rank: null, stationary: "100.000000" }, after: null },
    { model: "invalid", before: { rank: null, stationary: null, observed: "0.000000", reasons: [
      "zero acceptable holding duration", "no user-initiated transitions",
    ] }, after: { rank: null, stationary: "50.000000" } },
  ]);

  const { path: other } = await configure(request, []);
  const otherReport = await request.get(`${other}/comparison?before=a&after=b`);
  expect(otherReport.status()).toBe(200);
  expect(await otherReport.json()).toMatchObject({
    compared: [], excluded: [],
  });
  expect((await request.get(`${path}/comparison?before=a&after=unknown`)).status()).toBe(404);
  expect((await request.get(`${path}/comparison?before=a&after=a`)).status()).toBe(422);
});

test("Chromium shows movement in After rank order and preserves evidence for excluded combinations", async ({ page, request }) => {
  const { id, path } = await configure(request, ["w", "x", "y", "z", "invalid"]);
  const models = ["w", "x", "y", "z"];
  for (const [variant, scores] of [["a", [90, 90, 90, 10]], ["b", [90, 50, 50, 50]]] as const) {
    for (const [index, score] of scores.entries()) {
      await observe(request, path, models[index], variant, [score, 100 - score, 1, 1]);
    }
  }
  await observe(request, path, "invalid", "a", [0, 1, 0, 0]);

  await page.goto(`/?control=${id}`);
  const comparison = page.getByRole("region", { name: "Compare evaluation variants" });
  await comparison.getByLabel("Before", { exact: true }).selectOption("a");
  await comparison.getByLabel("After", { exact: true }).selectOption("b");
  await comparison.getByRole("button", { name: "Compare variants" }).click();
  const table = comparison.getByRole("table", { name: "Comparison ranks" });
  await expect(table.getByRole("rowheader")).toHaveText(["w", "x", "y", "z"]);
  const rows = table.locator(":scope > tbody > tr");
  for (const [index, [before, after]] of [[1, 1], [1, 2], [1, 2], [4, 2]].entries()) {
    const cells = rows.nth(index).locator(":scope > td");
    await expect(cells.nth(1)).toHaveText(String(before));
    await expect(cells.nth(2)).toHaveText(String(after));
  }
  await expect(rows.nth(0)).toContainText("Unchanged");
  await expect(rows.nth(1)).toContainText("↓ 1 place");
  await expect(rows.nth(2)).toContainText("↓ 1 place");
  await expect(rows.nth(3)).toContainText("↑ 2 places");
  await expect(rows.nth(1)).toContainText("-40.000000");
  await expect(rows.nth(3)).toContainText("+40.000000");

  const excluded = comparison.getByRole("table", { name: "Excluded combinations" });
  await expect(excluded).toContainText("zero acceptable holding duration");
  await expect(excluded).toContainText("no user-initiated transitions");
  await expect(excluded).toContainText("No observation");
  await excluded.getByText("Inspect evidence", { exact: true }).click();
  await expect(excluded.getByRole("row", { name: /Unacceptable holding duration/ })).toContainText("1");

  await comparison.getByLabel("After", { exact: true }).selectOption("empty");
  await comparison.getByRole("button", { name: "Compare variants" }).click();
  await expect(comparison.getByText("No common rankable combinations.")).toBeVisible();
  await expect(excluded.getByRole("rowheader", { name: "w", exact: true })).toBeVisible();
  await expect(table).toHaveCount(0);

  await comparison.getByLabel("After", { exact: true }).selectOption("a");
  await comparison.getByRole("button", { name: "Compare variants" }).click();
  await expect(comparison.getByRole("alert")).toHaveText("Select two distinct evaluation variants.");
});
