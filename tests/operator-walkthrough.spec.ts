import { randomUUID } from "node:crypto";
import type { Locator } from "@playwright/test";
import { expect, test } from "./browser-test.ts";

test("an operator can compare sunset with a fixed clock time using lighting evidence", async ({ page, request }) => {
  const control = `evening-color-${randomUUID()}`;

  async function create(kind: string, id: string, name: string) {
    const action = `Create ${kind}`;
    const form = page.getByRole("form", { name: action, exact: true });
    await form.getByLabel("Identifier").fill(id);
    await form.getByLabel("Name").fill(name);
    await form.getByRole("button", { name: action, exact: true }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }

  await test.step("Configure the lighting experiment in the browser", async () => {
    await page.goto("/");
    await create("control", control, "Evening color change");
    for (const [kind, id, name] of [
      ["model", "sunset", "Sunset"],
      ["model", "fixed-clock", "Fixed clock time"],
      ["model", "sunset-plus-hour", "An hour after sunset"],
      ["condition", "occupied", "Occupied"],
      ["evaluation variant", "active-only", "Active only"],
      ["evaluation variant", "all-models", "Include inactive models"],
    ]) {
      await page.getByRole("button", { name: `Add ${kind}`, exact: true }).click();
      await create(kind, id, name);
    }
  });

  await test.step("Submit evidence through the observation API", async () => {
    for (const [variant, model, toUnacceptable, toAcceptable] of [
      ["active-only", "sunset", 1, 3],
      ["active-only", "fixed-clock", 1, 1],
      ["active-only", "sunset-plus-hour", 0, 0],
      ["all-models", "sunset", 3, 1],
      ["all-models", "fixed-clock", 1, 1],
    ] as const) {
      const response = await request.post(`/controls/${control}/observations`, {
        headers: { "Idempotency-Key": `${variant}-${model}` },
        data: {
          variant,
          model,
          condition: "occupied",
          acceptable_holding_ms: 100,
          unacceptable_holding_ms: 100,
          acceptable_to_unacceptable_transitions: toUnacceptable,
          unacceptable_to_acceptable_transitions: toAcceptable,
        },
      });
      expect(response.status(), `Observation for ${model} under ${variant}`).toBe(204);
    }
  });

  async function showRanking(variant: string) {
    await page.getByRole("combobox", { name: "Evaluation variant", exact: true }).selectOption(variant);
    await page.getByRole("button", { name: "Show report" }).click();
    await expect(page).toHaveURL(`/reports?control=${control}&variant=${variant}`);
  }

  const scores = page.getByRole("table", { name: "Scores", exact: true });
  const modelRow = (table: Locator, model: string) => table.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: model, exact: true }),
  });

  await test.step("Inspect why Sunset wins under Active only", async () => {
    await page.getByRole("link", { name: "Reports", exact: true }).click();
    await page.getByRole("combobox", { name: "Control", exact: true }).selectOption(control);
    await expect(page).toHaveURL(`/reports?control=${control}`);
    await showRanking("active-only");
    await expect(scores.getByRole("rowheader").first()).toHaveText("sunset");
    await expect(modelRow(scores, "sunset").getByRole("cell")).toHaveText([
      "occupied", "1", "75.000000%", "50.000000%", "Ranked",
    ]);
    await expect(modelRow(scores, "fixed-clock").getByRole("cell")).toHaveText([
      "occupied", "2", "50.000000%", "50.000000%", "Ranked",
    ]);
    await expect(modelRow(scores, "sunset-plus-hour").getByRole("cell")).toHaveText([
      "occupied", "N/A", "N/A", "50.000000%", "Unrankable: no user-initiated transitions",
    ]);

    await page.getByText("Evidence", { exact: true }).click();
    const evidence = page.getByRole("table", { name: "Evidence", exact: true });
    await expect(modelRow(evidence, "sunset").getByRole("cell")).toHaveText([
      "occupied", "100", "100", "1", "3",
    ]);
    await expect(modelRow(evidence, "fixed-clock").getByRole("cell")).toHaveText([
      "occupied", "100", "100", "1", "1",
    ]);
  });

  await test.step("Switch variants and distinguish a low score from missing evidence", async () => {
    await showRanking("all-models");
    await expect(scores.getByRole("rowheader").first()).toHaveText("fixed-clock");
    await expect(modelRow(scores, "fixed-clock").getByRole("cell")).toHaveText([
      "occupied", "1", "50.000000%", "50.000000%", "Ranked",
    ]);
    await expect(modelRow(scores, "sunset").getByRole("cell")).toHaveText([
      "occupied", "2", "25.000000%", "50.000000%", "Ranked",
    ]);
    await expect(modelRow(scores, "sunset-plus-hour").getByRole("cell")).toHaveText([
      "occupied", "N/A", "N/A", "N/A", "No observations",
    ]);
  });

  await test.step("Compare rank movement and inspect the excluded model", async () => {
    await page.getByRole("link", { name: "Configuration", exact: true }).click();
    const comparison = page.getByRole("region", { name: "Compare evaluation variants" });
    await comparison.getByLabel("Before", { exact: true }).selectOption("active-only");
    await comparison.getByLabel("After", { exact: true }).selectOption("all-models");
    await comparison.getByRole("button", { name: "Compare variants" }).click();

    const ranks = comparison.getByRole("table", { name: "Comparison ranks" });
    await expect(ranks.getByRole("rowheader")).toHaveText(["fixed-clock", "sunset"]);
    await expect(modelRow(ranks, "fixed-clock")).toContainText("↑ 1 place gained");
    const sunset = modelRow(ranks, "sunset");
    await expect(sunset).toContainText("↓ 1 place lost");
    await expect(sunset.getByRole("cell", { name: "-50.000000", exact: true })).toBeVisible();

    const excluded = comparison.getByRole("table", { name: "Excluded combinations" });
    const laterSunset = modelRow(excluded, "sunset-plus-hour");
    await expect(laterSunset).toContainText("Before no user-initiated transitions");
    await expect(laterSunset).toContainText("After No observation");
    await laterSunset.getByText("Inspect evidence", { exact: true }).click();
    const evidence = laterSunset.getByRole("table", { name: "Evidence for sunset-plus-hour / occupied" });
    await expect(evidence.getByRole("row", { name: /Acceptable holding duration/ }).getByRole("cell"))
      .toHaveText(["100", "N/A"]);
  });
});
