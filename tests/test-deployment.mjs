import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

const execute = promisify(execFile);

export async function withTestDeployment(run) {
  const project = `analytics-test-${randomUUID()}`;
  const env = { ...process.env, BIND_ADDRESS: "127.0.0.1", HOST_PORT: "0" };
  const controller = new AbortController();

  async function runCompose(args, timeout, signal) {
    const command = execute(
      "docker", ["compose", "-f", "compose.yaml", "-p", project, ...args],
      { env, timeout, signal, killSignal: "SIGKILL", maxBuffer: 8 * 1024 * 1024 },
    );
    command.child.stderr?.pipe(process.stderr, { end: false });
    const { stdout } = await command;
    return stdout.trim();
  }

  const compose = (...args) => runCompose(args, 300_000, controller.signal);

  async function appOrigin() {
    const address = await compose("port", "app", "8080");
    assert.match(address, /^127\.0\.0\.1:[1-9]\d*$/, "Compose must publish a loopback port");
    return `http://${address}`;
  }

  let teardown;
  function cleanup() {
    teardown ??= runCompose(["down", "--volumes", "--remove-orphans", "--rmi", "local"], 30_000)
      .catch((error) => {
        console.error(`Could not clean up Compose project ${project}: ${error.message}`);
        process.exitCode ||= 1;
      });
    return teardown;
  }

  let shutdownDeadline;
  const signals = { SIGINT: 130, SIGTERM: 143 };
  const handlers = Object.entries(signals).map(([signal, status]) => {
    const stop = () => {
      if (controller.signal.aborted) return;
      process.exitCode = status;
      shutdownDeadline = setTimeout(async () => {
        await cleanup();
        process.exit(status);
      }, 5_000);
      controller.abort(new Error(`Test deployment interrupted by ${signal}`));
    };
    process.on(signal, stop);
    return [signal, stop];
  });

  console.log(`Starting test deployment ${project}`);
  try {
    await compose("up", "--build", "--detach", "--wait", "--wait-timeout", "60");
    controller.signal.throwIfAborted();
    await run({ compose, appOrigin, signal: controller.signal });
  } catch (error) {
    console.error(controller.signal.reason ?? error);
    process.exitCode ||= 1;
    if (!controller.signal.aborted) {
      try {
        console.error(await runCompose(["logs", "--tail", "30", "app"], 10_000, controller.signal));
      } catch (logError) {
        console.error(`Could not read application logs: ${logError.message}`);
      }
    }
  } finally {
    clearTimeout(shutdownDeadline);
    await cleanup();
    for (const [signal, stop] of handlers) process.removeListener(signal, stop);
  }
}
