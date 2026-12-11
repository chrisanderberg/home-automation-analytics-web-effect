import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("compares ranks only among pairs with usable evidence in both variants", async ({ page, request }) => {
  const control = `comparison-${randomUUID()}`;
  const path = `/controls/${control}`;
  expect((await request.post("/controls", { data: { id: control } })).status()).toBe(201);
  for (const [collection, ids] of Object.entries({
    models: ["solo", "sunset", "clock", "steady", "diagnostic", "other"],
    conditions: ["clear"],
    variants: ["before", "after", "disjoint"],
  })) {
    for (const id of ids) {
      expect((await request.post(`${path}/${collection}`, { data: { id } })).status()).toBe(201);
    }
  }

  const observations = [
    ["solo", "before", 100, 0, 1],
    ["sunset", "before", 100, 1, 3],
    ["sunset", "after", 100, 3, 1],
    ["clock", "before", 100, 3, 1],
    ["clock", "after", 100, 0, 1],
    ["steady", "before", 100, 4, 1],
    ["steady", "after", 100, 4, 1],
    ["diagnostic", "before", 100, 0, 0],
    ["diagnostic", "after", 0, 1, 1],
    ["other", "disjoint", 100, 1, 1],
  ] as const;
  for (const [model, variant, acceptable, out, into] of observations) {
    expect((await request.post(`${path}/observations`, {
      headers: { "Idempotency-Key": `${model}-${variant}` },
      data: {
        model,
        condition: "clear",
        variant,
        acceptable_holding_ms: acceptable,
        unacceptable_holding_ms: 100,
        acceptable_to_unacceptable_transitions: out,
        unacceptable_to_acceptable_transitions: into,
      },
    })).status()).toBe(204);
  }

  await page.goto("/");
  await page.getByRole("navigation", { name: "Controls" }).getByRole("link", { name: control }).click();
  await page.getByRole("link", { name: "Compare two variants" }).click();
  await page.getByLabel("Before", { exact: true }).selectOption("before");
  await page.getByLabel("After", { exact: true }).selectOption("after");

  const results = page.getByRole("table", { name: "Rank movement" });
  const sunset = results.getByRole("row").filter({ hasText: "sunset" });
  const clock = results.getByRole("row").filter({ hasText: "clock" });
  const steady = results.getByRole("row").filter({ hasText: "steady" });
  await expect(sunset.getByRole("cell")).toHaveText(["clear", "1", "2", "Lost 1 place", "-50.00 pp"]);
  await expect(clock.getByRole("cell")).toHaveText(["clear", "2", "1", "Gained 1 place", "+75.00 pp"]);
  await expect(steady.getByRole("cell")).toHaveText(["clear", "3", "3", "Unchanged", "0.00 pp"]);

  await page.getByRole("button", { name: "Inspect sunset / clear" }).click();
  const sunsetEvidence = page.getByRole("region", { name: "Evidence for sunset / clear" });
  const evidenceRow = (measure: string) => sunsetEvidence.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: measure, exact: true }),
  });
  await expect(evidenceRow("Stationary acceptability").getByRole("cell")).toHaveText(["75.00%", "25.00%"]);
  await expect(evidenceRow("Observed acceptability").getByRole("cell")).toHaveText(["50.00%", "50.00%"]);
  await expect(evidenceRow("Acceptable duration (ms)").getByRole("cell")).toHaveText(["100", "100"]);
  await expect(evidenceRow("Unacceptable duration (ms)").getByRole("cell")).toHaveText(["100", "100"]);
  await expect(evidenceRow("Transitions into unacceptable").getByRole("cell")).toHaveText(["1", "3"]);
  await expect(evidenceRow("Transitions into acceptable").getByRole("cell")).toHaveText(["3", "1"]);

  await page.getByRole("button", { name: "Inspect clock / clear" }).click();
  await expect(page.getByRole("region", { name: "Evidence for clock / clear" })
    .getByRole("row").filter({ hasText: "Diagnostics" }).getByRole("cell"))
    .toHaveText(["None", "Only one transition direction observed."]);

  const exclusions = page.getByRole("table", { name: "Excluded pairs" });
  await expect(exclusions.getByRole("row").filter({ hasText: "solo" }).getByRole("cell"))
    .toHaveText(["clear", "Rankable", "No observations"]);
  await expect(exclusions.getByRole("row").filter({ hasText: "diagnostic" }).getByRole("cell"))
    .toHaveText(["clear", "Unrankable: No user-initiated transitions.", "Unrankable: Zero acceptable holding duration."]);

  await page.getByLabel("After", { exact: true }).selectOption("disjoint");
  await expect(page.getByText("No model-condition pairs are rankable in both variants.")).toBeVisible();
  await expect(results).toHaveCount(0);
  await expect(exclusions.getByRole("row").filter({ hasText: "other" }).getByRole("cell"))
    .toHaveText(["clear", "No observations", "Rankable"]);
});
