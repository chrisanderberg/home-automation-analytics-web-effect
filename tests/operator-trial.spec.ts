import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { definitions, dimming, loadObservations, warming } from "../.scratch/one-shot-02/trial/sample.ts";

async function addDefinition(page: Page, kind: string, [id, name, description]: string[]) {
  await page.getByRole("button", { name: `Add ${kind}`, exact: true }).click();
  const form = page.getByRole("form", { name: `Create ${kind}`, exact: true });
  await form.getByLabel("Identifier").fill(id);
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Description").fill(description);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(description, { exact: true })).toBeVisible();
}

test("finds the lighting leaders and checks the evidence and CSV", async ({ page, request, baseURL }) => {
  await page.goto("/");
  if (process.env.LIGHTING_TRIAL_VERIFY_ONLY !== "1") {
    await addDefinition(page, "control", dimming);
    await addDefinition(page, "control", warming);
    for (const [kind, items] of [
      ["model", definitions.models],
      ["condition", definitions.conditions],
      ["evaluation variant", definitions.variants],
    ] as const) {
      for (const item of items) await addDefinition(page, kind, item);
    }
    await loadObservations(baseURL ?? page.url());
    await loadObservations(baseURL ?? page.url());
  }

  await page.goto("/");
  const controls = page.getByRole("navigation", { name: "Controls" });
  await expect(controls.getByRole("link", { name: dimming[1] })).toBeVisible();
  await controls.getByRole("link", { name: warming[1] }).click();
  await expect(page.getByText(warming[2], { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Rank within one variant" }).click();

  const grid = page.getByRole("table", { name: "Model ranks by condition" });
  const variant = page.getByLabel("Evaluation variant");
  const noData = "No observations";
  const expectGrid = async (cells: string[][]) => {
    await expect(grid.getByRole("columnheader")).toHaveText(["Model", "Clear", "Overcast", "Rain"]);
    await expect(grid.getByRole("rowheader")).toHaveText(["Fixed clock", "Sundial", "Sunset", "Untried"]);
    for (const [index, row] of cells.entries()) {
      await expect(grid.getByRole("row").nth(index + 1).getByRole("cell")).toHaveText(row);
    }
  };

  await variant.selectOption("before");
  await expectGrid([
    ["Rank 2", "Rank 4", noData],
    ["Rank 1Warning", noData, noData],
    ["Rank 2", "Unrankable", noData],
    [noData, noData, noData],
  ]);
  const fixedClear = grid.getByRole("row").filter({ hasText: "Fixed clock" }).getByRole("cell").first();
  const sunsetClear = grid.getByRole("row").filter({ hasText: "Sunset" }).getByRole("cell").first();
  for (const cell of [fixedClear, sunsetClear]) {
    await expect(cell.getByRole("button")).toHaveCSS("background-color", "rgb(250, 222, 126)");
  }
  await fixedClear.getByRole("button").click();
  const evidence = page.getByRole("region", { name: "Selected evidence" });
  for (const value of ["50.00%", "75.00%", "1", "3", "No diagnostics"]) {
    await expect(evidence.getByText(value, { exact: true })).toBeVisible();
  }
  await expect(evidence.getByText("100 ms", { exact: true })).toHaveCount(2);

  await variant.selectOption("after");
  await expectGrid([
    ["Rank 2", "Rank 3", noData],
    [noData, noData, noData],
    ["Rank 1", "Unrankable", noData],
    [noData, noData, noData],
  ]);
  await page.getByRole("link", { name: "Compare two variants" }).click();
  await expect(controls.getByRole("link", { name: warming[1] })).toHaveAttribute("aria-current", "page");
  await page.getByLabel("Before", { exact: true }).selectOption("before");
  await page.getByLabel("After", { exact: true }).selectOption("after");
  const movement = page.getByRole("table", { name: "Rank movement" });
  await expect(movement.getByRole("row").filter({ hasText: "Sunset" }).getByRole("cell"))
    .toHaveText(["Clear (clear)", "1", "1", "Unchanged", "0.00 pp"]);
  const fixedRows = movement.getByRole("row").filter({ hasText: "Fixed clock" });
  await expect(fixedRows.filter({ hasText: "Clear (clear)" }).getByRole("cell"))
    .toHaveText(["Clear (clear)", "1", "2", "Lost 1 place", "-50.00 pp"]);
  await expect(fixedRows.filter({ hasText: "Overcast (overcast)" }).getByRole("cell"))
    .toHaveText(["Overcast (overcast)", "3", "3", "Unchanged", "-5.00 pp"]);
  const exclusions = page.getByRole("table", { name: "Excluded pairs" });
  await expect(exclusions.getByRole("row").filter({ hasText: "Sundial" }).getByRole("cell"))
    .toHaveText(["Clear (clear)", "Rankable", noData]);
  await expect(exclusions.getByRole("row").filter({ hasText: "Sunset" }).getByRole("cell"))
    .toHaveText(["Overcast (overcast)", "Unrankable: Zero acceptable holding duration.", "Unrankable: No user-initiated transitions."]);

  const answerKey = await readFile(new URL("../.scratch/one-shot-02/trial/answer-key.md", import.meta.url), "utf8");
  const expectedCsv = answerKey.split("```csv\n")[1].split("```")[0];
  const csv = await request.get(`/controls/${warming[0]}/data.csv`);
  expect(csv.status()).toBe(200);
  expect((await csv.text()).replaceAll("\r\n", "\n").trimEnd()).toBe(expectedCsv.trimEnd());
  const emptyCsv = await request.get(`/controls/${dimming[0]}/data.csv`);
  expect(emptyCsv.status()).toBe(200);
  expect((await emptyCsv.text()).trimEnd()).toBe(expectedCsv.split("\n")[0]);
});
