import { spawnSync } from "node:child_process";
import { runRecovery } from "./recovery.mjs";
import { withTestDeployment } from "./test-deployment.mjs";

const [mode, ...playwrightArgs] = process.argv.slice(2);
if (mode !== "fast" && mode !== "full") {
  console.error("Usage: node tests/run-suite.mjs <fast|full> [Playwright options]");
  process.exit(2);
}

await withTestDeployment(async (deployment) => {
  if (mode === "full") await runRecovery(deployment);

  const baseURL = deployment.appOrigin();
  console.log(`Running Playwright ${mode} checks against ${baseURL}`);
  const selection = mode === "fast" ? ["--grep", "@api"] : [];
  const result = spawnSync(
    process.execPath,
    ["node_modules/@playwright/test/cli.js", "test", ...selection, ...playwrightArgs],
    { env: { ...process.env, BASE_URL: baseURL }, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    throw new Error(`Playwright failed with ${result.signal ?? `exit status ${result.status}`}`);
  }
});
