// Run from the repository root with Node.js and Docker Compose:
//   node tests/recovery.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";

const project = `analytics-recovery-${randomUUID()}`;
const path = "/controls/evening-light";
const definitions = [
  ["/controls", "evening-light", "Evening light", "Switch to a warmer color"],
  [`${path}/models`, "fixed", "Fixed time", "Switch at 7 p.m."],
  [`${path}/models`, "sunset", "Sunset", "Switch at local sunset"],
  [`${path}/conditions`, "occupied", "Occupied", "Someone is home"],
  [`${path}/variants`, "active", "Active models", "Observe the model driving the light"],
  [`${path}/variants`, "all", "All models", "Observe competing models too"],
];

const csvHeader = "model,condition,variant,acceptable_holding_ms,unacceptable_holding_ms,acceptable_to_unacceptable_transitions,unacceptable_to_acceptable_transitions";
const originalRows = [
  "fixed,occupied,active,100,100,1,1",
  "fixed,occupied,all,100,100,1,1",
  "sunset,occupied,active,100,100,1,3",
  "sunset,occupied,all,100,100,1,3",
];
const rowsAfterLostResponse = [
  originalRows[0],
  "fixed,occupied,all,200,200,1,5",
  originalRows[2],
  originalRows[3],
];

function compose(...args) {
  return execFileSync("docker", ["compose", "-f", "compose.yaml", "-p", project, ...args], {
    env: { ...process.env, BIND_ADDRESS: "127.0.0.1", HOST_PORT: "0" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function appOrigin() {
  const address = compose("port", "app", "8080");
  assert.match(address, /^127\.0\.0\.1:[1-9]\d*$/, "Compose must publish a loopback port");
  return `http://${address}`;
}

function postJson(body, key) {
  const headers = { "Content-Type": "application/json" };
  if (key !== undefined) headers["Idempotency-Key"] = key;
  return { method: "POST", headers, body: JSON.stringify(body) };
}

function observation(model, variant, reverseTransitions, forwardTransitions = 1) {
  return {
    model,
    condition: "occupied",
    variant,
    acceptable_holding_ms: 100,
    unacceptable_holding_ms: 100,
    acceptable_to_unacceptable_transitions: forwardTransitions,
    unacceptable_to_acceptable_transitions: reverseTransitions,
  };
}

async function request(origin, endpoint, status, options) {
  const response = await fetch(origin + endpoint, {
    ...options,
    headers: { ...options?.headers, Connection: "close" },
    signal: AbortSignal.timeout(5_000),
  });
  const body = await response.text();
  assert.equal(response.status, status, `${options?.method ?? "GET"} ${endpoint}: ${body}`);
  return body;
}

async function snapshot(origin) {
  const configuration = [];
  for (const [collection, id, name, description] of definitions) {
    const definition = JSON.parse(await request(origin, `${collection}/${id}`, 200));
    assert.deepEqual(definition, { id, name, description }, `definition ${collection}/${id}`);
    configuration.push(definition);
  }
  return {
    configuration,
    csv: await request(origin, `${path}/data.csv`, 200),
    activeRanking: JSON.parse(await request(origin, `${path}/reports/ranking/active`, 200)),
    allRanking: JSON.parse(await request(origin, `${path}/reports/ranking/all`, 200)),
    comparison: JSON.parse(await request(origin, `${path}/comparison?before=active&after=all`, 200)),
  };
}

function assertEvidence(state, rows, allScores, rankChanges) {
  assert.equal(state.csv, [csvHeader, ...rows, ""].join("\r\n"));
  const scores = (ranking) => ranking.map(({ model, rank, stationary, observed }) =>
    [model, rank, stationary, observed]);
  assert.deepEqual(scores(state.activeRanking), [
    ["sunset", 1, "75.000000", "50.000000"],
    ["fixed", 2, "50.000000", "50.000000"],
  ]);
  assert.deepEqual(scores(state.allRanking), allScores);
  assert.deepEqual(state.comparison.compared.map(({ model, rankChange }) => [model, rankChange]), rankChanges);
  assert.deepEqual(state.comparison.excluded, []);
}

async function interruptObservation(origin, options, { deliver }) {
  // Drop the exchange either before forwarding the request or after the app
  // commits. In both cases the client connection closes without a response.
  let upstreamError;
  const proxy = createServer(async (incoming, outgoing) => {
    try {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(chunk);
      if (!deliver) return;
      await request(origin, incoming.url, 204, {
        method: incoming.method,
        headers: {
          "Content-Type": incoming.headers["content-type"],
          "Idempotency-Key": incoming.headers["idempotency-key"],
        },
        body: Buffer.concat(chunks),
      });
    } catch (error) {
      upstreamError = error;
    } finally {
      outgoing.destroy();
    }
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  try {
    const { port } = proxy.address();
    await assert.rejects(
      new Promise((resolve, reject) => {
        const client = httpRequest(`http://127.0.0.1:${port}${path}/observations`, {
          method: options.method,
          headers: { ...options.headers, "Content-Length": Buffer.byteLength(options.body) },
          signal: AbortSignal.timeout(10_000),
        }, (response) => {
          response.resume();
          resolve(response.statusCode);
        });
        client.on("error", reject);
        client.end(options.body);
      }),
      { code: "ECONNRESET" },
      "the client should lose the connection without receiving a response",
    );
    if (upstreamError) throw upstreamError;
  } finally {
    const closed = once(proxy, "close");
    proxy.close();
    proxy.closeAllConnections();
    await closed;
  }
}

function cleanup() {
  compose("down", "--volumes", "--remove-orphans", "--rmi", "local");
}

async function run() {
  compose("up", "--build", "--detach", "--wait", "--wait-timeout", "60");
  let origin = appOrigin();
  for (const [collection, id, name, description] of definitions) {
    await request(origin, collection, 201, postJson({ id, name, description }));
  }
  for (const variant of ["active", "all"]) {
    await request(origin, `${path}/observations`, 204, postJson(observation("fixed", variant, 1), `fixed-${variant}`));
    await request(origin, `${path}/observations`, 204, postJson(observation("sunset", variant, 3), `sunset-${variant}`));
  }

  const beforeRecreation = await snapshot(origin);
  assertEvidence(beforeRecreation, originalRows, [
    ["sunset", 1, "75.000000", "50.000000"],
    ["fixed", 2, "50.000000", "50.000000"],
  ], [["sunset", 0], ["fixed", 0]]);

  const originalContainer = compose("ps", "-q", "app");
  assert.ok(originalContainer, "expected a running application container");
  compose("up", "--force-recreate", "--detach", "--wait", "--wait-timeout", "60");
  assert.notEqual(compose("ps", "-q", "app"), originalContainer, "Compose should replace the application container");
  origin = appOrigin();
  assert.deepEqual(await snapshot(origin), beforeRecreation, "state after orderly recreation");
  await request(origin, `${path}/observations`, 204, postJson(observation("fixed", "all", 1), "fixed-all"));
  assert.deepEqual(await snapshot(origin), beforeRecreation, "acknowledged key should still deduplicate");
  console.log("Orderly recreation preserved configuration, reports, evidence, and the acknowledged key.");

  const lostResponse = postJson(observation("fixed", "all", 4, 0), "lost-response");
  const lostRequest = postJson(observation("fixed", "active", 1), "lost-request");
  await interruptObservation(origin, lostResponse, { deliver: true });
  await interruptObservation(origin, lostRequest, { deliver: false });
  const beforeKill = await snapshot(origin);
  assertEvidence(beforeKill, rowsAfterLostResponse, [
    ["fixed", 1, "83.333333", "50.000000"],
    ["sunset", 2, "75.000000", "50.000000"],
  ], [["fixed", -1], ["sunset", 1]]);

  compose("kill", "-s", "SIGKILL", "app");
  compose("up", "--detach", "--wait", "--wait-timeout", "60");
  origin = appOrigin();
  assert.deepEqual(await snapshot(origin), beforeKill, "state after SIGKILL");
  await request(origin, `${path}/observations`, 204, lostResponse);
  assert.deepEqual(await snapshot(origin), beforeKill, "retry after a lost response should preserve totals");
  await request(origin, `${path}/observations`, 204, lostRequest);
  const afterRetries = await snapshot(origin);
  assertEvidence(afterRetries, [
    "fixed,occupied,active,200,200,2,2",
    ...rowsAfterLostResponse.slice(1),
  ], [
    ["fixed", 1, "83.333333", "50.000000"],
    ["sunset", 2, "75.000000", "50.000000"],
  ], [["fixed", -1], ["sunset", 1]]);
  await request(origin, `${path}/observations`, 204, lostRequest);
  assert.deepEqual(await snapshot(origin), afterRetries, "another retry should preserve the recovered totals");
  console.log("SIGKILL recovery preserved configuration, reports, and evidence. Both interrupted submissions contributed exactly once.");
}

for (const [signal, status] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.once(signal, () => {
    try {
      cleanup();
    } finally {
      process.exit(status);
    }
  });
}

try {
  await run();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
  try {
    console.error(compose("logs", "--tail", "30", "app"));
  } catch (logError) {
    console.error("Could not read application logs:", logError.message);
  }
} finally {
  cleanup();
}
