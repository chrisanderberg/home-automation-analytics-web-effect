import { spawn } from "node:child_process";
import { once } from "node:events";
import { runRecovery } from "./recovery.mjs";
import { withTestDeployment } from "./test-deployment.mjs";

const [mode, ...playwrightArgs] = process.argv.slice(2);
if (mode !== "fast" && mode !== "full") {
  console.error("Usage: node tests/run-suite.mjs <fast|full> [Playwright options]");
  process.exit(2);
}

await withTestDeployment(async (deployment) => {
  if (mode === "full") await runRecovery(deployment);

  const baseURL = await deployment.appOrigin();
  deployment.signal.throwIfAborted();
  console.log(`Running Playwright ${mode} checks against ${baseURL}`);
  const selection = mode === "fast" ? ["--grep", "@api"] : [];
  const playwright = spawn(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test", ...selection, ...playwrightArgs],
    { env: { ...process.env, BASE_URL: baseURL }, stdio: "inherit" },
  );
  const cancel = () => playwright.kill();
  deployment.signal.addEventListener("abort", cancel, { once: true });
  try {
    const [status, signal] = await once(playwright, "exit");
    if (status !== 0) {
      process.exitCode ||= status ?? 1;
      throw new Error(`Playwright failed with ${signal ?? `exit status ${status}`}`);
    }
  } finally {
    deployment.signal.removeEventListener("abort", cancel);
  }
});
