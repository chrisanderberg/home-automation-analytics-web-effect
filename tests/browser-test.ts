import { test as base } from "@playwright/test";

export const test = base.extend<{ browserDiagnostics: void }>({
  browserDiagnostics: [async ({ page }, use, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.stack ?? error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await use();

    if (info.status !== info.expectedStatus) {
      await info.attach("browser-errors", {
        body: errors.join("\n") || "No browser errors captured",
        contentType: "text/plain",
      });
    }
  }, { auto: true }],
});

export { expect } from "@playwright/test";
