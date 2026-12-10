import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

export async function withTestDeployment(run) {
  const project = `analytics-test-${randomUUID()}`;
  const env = { ...process.env, BIND_ADDRESS: "127.0.0.1", HOST_PORT: "0" };
  const runCompose = (args, timeout) => execFileSync(
    "docker", ["compose", "-f", "compose.yaml", "-p", project, ...args],
    { env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout, killSignal: "SIGKILL" },
  ).trim();
  const compose = (...args) => runCompose(args);

  function appOrigin() {
    const address = compose("port", "app", "8080");
    assert.match(address, /^127\.0\.0\.1:[1-9]\d*$/, "Compose must publish a loopback port");
    return `http://${address}`;
  }

  function cleanup() {
    try {
      runCompose(["down", "--volumes", "--remove-orphans", "--rmi", "local"], 30_000);
    } catch (error) {
      console.error(`Could not clean up Compose project ${project}: ${error.message}`);
      process.exitCode ||= 1;
    }
  }

  const controller = new AbortController();
  let shutdownDeadline;
  const signals = { SIGINT: 130, SIGTERM: 143 };
  const handlers = Object.entries(signals).map(([signal, status]) => {
    const stop = () => {
      if (controller.signal.aborted) return;
      process.exitCode = status;
      shutdownDeadline = setTimeout(() => {
        cleanup();
        process.exit(status);
      }, 5_000);
      controller.abort(new Error(`Test deployment interrupted by ${signal}`));
    };
    process.on(signal, stop);
    return [signal, stop];
  });

  console.log(`Starting test deployment ${project}`);
  try {
    compose("up", "--build", "--detach", "--wait", "--wait-timeout", "60");
    controller.signal.throwIfAborted();
    await run({ compose, appOrigin, signal: controller.signal });
  } catch (error) {
    console.error(error);
    process.exitCode ||= 1;
    try {
      console.error(runCompose(["logs", "--tail", "30", "app"], 10_000));
    } catch (logError) {
      console.error(`Could not read application logs: ${logError.message}`);
    }
  } finally {
    clearTimeout(shutdownDeadline);
    cleanup();
    for (const [signal, stop] of handlers) process.removeListener(signal, stop);
  }
}
