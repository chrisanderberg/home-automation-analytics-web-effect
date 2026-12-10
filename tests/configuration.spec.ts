import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const browserErrors = new WeakMap<object, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
});

test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) {
    await info.attach("browser-errors", {
      body: browserErrors.get(page)?.join("\n") || "No browser errors captured",
      contentType: "text/plain",
    });
  }
});

test("creates a lighting control and finds it after reload", async ({ page }) => {
  const id = `evening-color-${randomUUID()}`;
  await test.step("Create the evening color change control", async () => {
    await page.goto("/");
    const form = page.getByRole("form", { name: "Create control" });
    await form.getByLabel("Identifier").fill(id);
    await form.getByLabel("Name").fill("Evening color change");
    await form.getByLabel("Description").fill("Switch from 5000 K to 3000 K.");
    await form.getByRole("button", { name: "Create control" }).click();
    await expect(page.getByRole("heading", { name: "Evening color change" })).toBeVisible();
  });
  await test.step("Reload and find the saved definition", async () => {
    await page.reload();
    await expect(page.getByRole("heading", { name: "Evening color change" })).toBeVisible();
    await expect(page.getByText(id, { exact: true })).toBeVisible();
    await expect(page.getByText("Switch from 5000 K to 3000 K.")).toBeVisible();
  });
});

test("manages definitions separately for the two lighting controls", async ({ page }) => {
  const suffix = randomUUID();
  const colorId = `color-${suffix}`;
  const dimId = `dimming-${suffix}`;

  async function create(label: string, id: string, name: string) {
    const form = page.getByRole("form", { name: `Create ${label}`, exact: true });
    await form.getByLabel("Identifier").fill(id);
    await form.getByLabel("Name").fill(name);
    await form.getByRole("button", { name: `Create ${label}`, exact: true }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }

  await test.step("Create the evening color and late-night dimming controls", async () => {
    await page.goto("/");
    await create("control", colorId, `Evening color ${suffix}`);
    await page.getByRole("button", { name: "Add control", exact: true }).click();
    await create("control", dimId, `Late-night dimming ${suffix}`);
  });

  await test.step("Configure both controls with their own definitions", async () => {
    for (const experiment of [
      { id: dimId, model: "An hour after sunset", variant: "Active only" },
      { id: colorId, model: "Sunset", variant: "Include inactive models" },
    ]) {
      await page.goto(`/?control=${experiment.id}`);
      for (const [kind, id, name] of [
        ["model", "first", experiment.model],
        ["condition", "weekday", "Weekday"],
        ["evaluation variant", "first", experiment.variant],
      ]) {
        await page.getByRole("button", { name: `Add ${kind}`, exact: true }).click();
        await create(kind, id, name);
      }
    }
  });

  await test.step("Create distinct identities and edit variant metadata", async () => {
    await page.getByRole("button", { name: "Add model", exact: true }).click();
    await create("model", "sunset-v2", "Thirty minutes after sunset");
    await page.getByRole("button", { name: "Add evaluation variant", exact: true }).click();
    await create("evaluation variant", "second", "Active only");
    await page.getByRole("button", { name: "Edit evaluation variant Active only", exact: true }).click();
    const edit = page.getByRole("form", { name: "Edit evaluation variant", exact: true });
    await edit.getByLabel("Description").fill("Observe the model driving the control.");
    await edit.getByRole("button", { name: "Save metadata" }).click();
    await expect(page.getByText("Observe the model driving the control.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Include inactive models" })).toBeVisible();
  });

  await test.step("Browse dimming and check control isolation", async () => {
    await page.getByRole("link", { name: `Late-night dimming ${suffix}` }).click();
    await expect(page.getByRole("heading", { name: "An hour after sunset" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Thirty minutes after sunset" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Include inactive models" })).toHaveCount(0);
  });
});
