import { randomUUID } from "node:crypto";
import { expect, test } from "./browser-test.ts";

// The tie, precision, and diagnostic rows use the FastAPI prototype's test_reporting.py evidence.
const evidence = [
  ["ties", "Z", "100", "100", "1", "1"],
  ["ties", "B", "100", "100", "2", "6"],
  ["ties", "A", "100", "100", "1", "3"],
  ["precision", "A", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000000"],
  ["precision", "Z", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000001"],
  ["diagnostics", "perfect", "100", "100", "0", "2"],
  ["diagnostics", "zero", "100", "100", "2", "0"],
  ["diagnostics", "no-acceptable", "0", "100", "0", "1"],
  ["diagnostics", "no-transitions", "100", "100", "0", "0"],
  ["diagnostics", "no-unacceptable", "100", "0", "1", "0"],
  ["diagnostics", "no-duration", "0", "0", "1", "0"],
] as const;

test("ranks exact prototype scores and distinguishes observed evidence from missing combinations", async ({ request, page }) => {
  const control = `ranking-${randomUUID()}`;
  const path = `/controls/${control}`;
  expect((await request.post("/controls", { data: { id: control } })).status()).toBe(201);
  for (const [collection, ids] of Object.entries({
    models: [...new Set(evidence.map(([, model]) => model))],
    conditions: ["c"],
    variants: ["ties", "precision", "diagnostics", "empty"],
  })) {
    for (const id of ids) {
      expect((await request.post(`${path}/${collection}`, { data: { id } })).status()).toBe(201);
    }
  }
  for (const [variant, model, acceptable, unacceptable, au, ua] of evidence) {
    const response = await request.post(`${path}/observations`, {
      headers: { "Idempotency-Key": `${variant}-${model}`, "Content-Type": "application/json" },
      data: `{"variant":"${variant}","model":"${model}","condition":"c",
        "acceptable_holding_ms":${acceptable},"unacceptable_holding_ms":${unacceptable},
        "acceptable_to_unacceptable_transitions":${au},"unacceptable_to_acceptable_transitions":${ua}}`,
    });
    expect(response.status()).toBe(204);
  }

  await page.goto("/");
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await page.getByRole("combobox", { name: "Control", exact: true }).selectOption(control);
  await page.waitForURL(`**/reports?control=${control}`);
  const show = async (variant: string) => {
    await page.getByRole("combobox", { name: "Evaluation variant", exact: true }).selectOption(variant);
    await page.getByRole("button", { name: "Show report" }).click();
    await page.waitForURL(`**/reports?control=${control}&variant=${variant}`);
  };
  const scores = page.getByRole("table", { name: "Scores" });
  const row = (model: string) => scores.getByRole("row").filter({ has: page.getByRole("rowheader", { name: model, exact: true }) });
  await show("ties");
  await expect(scores.getByRole("rowheader").filter({ hasText: /^[ABZ]$/ })).toHaveText(["A", "B", "Z"]);
  await expect(row("A").getByRole("cell")).toHaveText(["c", "1", "75.000000%", "50.000000%", "Ranked"]);
  await expect(row("B").getByRole("cell")).toHaveText(["c", "1", "75.000000%", "50.000000%", "Ranked"]);
  await expect(row("Z").getByRole("cell")).toHaveText(["c", "3", "50.000000%", "50.000000%", "Ranked"]);

  await show("precision");
  await expect(scores.locator("tbody th").first()).toHaveText("Z");
  await expect(row("Z").getByRole("cell")).toHaveText(["c", "1", "50.000000%", "50.000000%", "Ranked"]);
  await expect(row("A").getByRole("cell")).toHaveText(["c", "2", "50.000000%", "50.000000%", "Ranked"]);
  await page.getByText("Evidence", { exact: true }).focus();
  await page.keyboard.press("Enter");
  const counters = page.getByRole("table", { name: "Evidence" });
  await expect(counters.getByRole("row").nth(1).getByRole("cell")).toHaveText([
    "c", "9223372036854775807", "9223372036854775807", "1000000000000", "1000000000001",
  ]);

  await show("diagnostics");
  await expect(row("perfect").getByRole("cell")).toHaveText(["c", "1", "100.000000%", "50.000000%", "Ranked: only one transition direction observed"]);
  await expect(row("zero").getByRole("cell")).toHaveText(["c", "2", "0.000000%", "50.000000%", "Ranked: only one transition direction observed"]);
  await expect(row("no-acceptable").getByRole("cell")).toHaveText(["c", "N/A", "N/A", "0.000000%", "Unrankable: zero acceptable holding duration"]);
  await expect(row("no-unacceptable").getByRole("cell")).toHaveText(["c", "N/A", "N/A", "100.000000%", "Unrankable: zero unacceptable holding duration"]);
  await expect(row("no-transitions").getByRole("cell")).toHaveText(["c", "N/A", "N/A", "50.000000%", "Unrankable: no user-initiated transitions"]);
  await expect(row("no-duration").getByRole("cell")).toHaveText(["c", "N/A", "N/A", "N/A", "Unrankable: zero acceptable holding duration; zero unacceptable holding duration"]);
  await expect(row("A").getByRole("cell")).toHaveText(["c", "N/A", "N/A", "N/A", "No observations"]);

  await show("empty");
  await expect(page.getByText("No observations for this evaluation variant.")).toBeVisible();
  expect((await request.get(`${path}/reports/ranking/missing`)).status()).toBe(404);
});
