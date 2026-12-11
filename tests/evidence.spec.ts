import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

const header = "model,condition,variant,acceptable_holding_ms,unacceptable_holding_ms,acceptable_to_unacceptable_transitions,unacceptable_to_acceptable_transitions\r\n";

async function configure(request: APIRequestContext) {
  const id = `evidence-${randomUUID()}`;
  expect((await request.post("/controls", { data: { id } })).status()).toBe(201);
  const path = `/controls/${id}`;
  for (const [collection, ids] of Object.entries({
    models: ["fixed", "sunset"],
    conditions: ["evening", "occupied"],
    variants: ["active-only", "all-models"],
  })) {
    for (const id of ids) {
      expect((await request.post(`${path}/${collection}`, { data: { id } })).status()).toBe(201);
    }
  }
  return path;
}

function submit(request: APIRequestContext, path: string, key: string | undefined, overrides = {}) {
  return request.post(`${path}/observations`, {
    headers: key === undefined ? undefined : { "Idempotency-Key": key },
    data: {
      model: "sunset",
      condition: "evening",
      variant: "all-models",
      acceptable_holding_ms: 100,
      unacceptable_holding_ms: 20,
      acceptable_to_unacceptable_transitions: 3,
      unacceptable_to_acceptable_transitions: 1,
      ...overrides,
    },
  });
}

test("exports accumulated evidence for one control, including inactive models and overlapping conditions", async ({ request }) => {
  const color = await configure(request);
  const dimming = await configure(request);
  const empty = await request.get(`${color}/data.csv`);
  expect(empty.status()).toBe(200);
  expect(empty.headers()["content-type"]).toContain("text/csv");
  expect(await empty.text()).toBe(header);

  expect((await submit(request, color, "first")).status()).toBe(204);
  expect((await submit(request, color, "second", {
    acceptable_holding_ms: 50,
    unacceptable_holding_ms: 5,
    acceptable_to_unacceptable_transitions: 0,
    unacceptable_to_acceptable_transitions: 2,
  })).status()).toBe(204);
  // The external system also measured the inactive fixed model in two overlapping conditions.
  expect((await submit(request, color, "fixed-evening", { model: "fixed" })).status()).toBe(204);
  expect((await submit(request, color, "fixed-occupied", { model: "fixed", condition: "occupied" })).status()).toBe(204);
  expect((await submit(request, color, "active-only", { variant: "active-only" })).status()).toBe(204);
  expect((await submit(request, dimming, "first", { acceptable_holding_ms: 900 })).status()).toBe(204);

  expect(await (await request.get(`${color}/data.csv`)).text()).toBe(header +
    "fixed,evening,all-models,100,20,3,1\r\n" +
    "fixed,occupied,all-models,100,20,3,1\r\n" +
    "sunset,evening,active-only,100,20,3,1\r\n" +
    "sunset,evening,all-models,150,25,3,3\r\n");
  expect(await (await request.get(`${dimming}/data.csv`)).text()).toBe(header +
    "sunset,evening,all-models,900,20,3,1\r\n");
});

test("counts identical submissions without an idempotency key as separate increments", async ({ request }) => {
  const path = await configure(request);
  expect((await submit(request, path, undefined)).status()).toBe(204);
  expect((await submit(request, path, undefined)).status()).toBe(204);
  expect(await (await request.get(`${path}/data.csv`)).text()).toBe(header +
    "sunset,evening,all-models,200,40,6,2\r\n");
});

test("preserves signed 64-bit totals and rolls back the entire submission on overflow", async ({ request }) => {
  const path = await configure(request);
  const sendLargeCounter = (counterDigits: string) => request.post(`${path}/observations`, {
    headers: { "Content-Type": "application/json", "Idempotency-Key": "large" },
    data: `{
      "model": "sunset",
      "condition": "evening",
      "variant": "all-models",
      "acceptable_holding_ms": ${counterDigits},
      "unacceptable_holding_ms": 0,
      "acceptable_to_unacceptable_transitions": 0,
      "unacceptable_to_acceptable_transitions": 0
    }`,
  });
  expect((await sendLargeCounter("9223372036854775808")).status()).toBe(422);
  expect((await sendLargeCounter("9223372036854775806")).status()).toBe(204);

  expect((await submit(request, path, "next", { acceptable_holding_ms: 2 })).status()).toBe(409);
  expect(await (await request.get(`${path}/data.csv`)).text()).toBe(header +
    "sunset,evening,all-models,9223372036854775806,0,0,0\r\n");
  expect((await submit(request, path, "next", { acceptable_holding_ms: 1 })).status()).toBe(204);
  expect(await (await request.get(`${path}/data.csv`)).text()).toBe(header +
    "sunset,evening,all-models,9223372036854775807,20,3,1\r\n");
});

test("validates observations and counts concurrent submissions once per control and key", async ({ request }) => {
  const path = await configure(request);
  const other = await configure(request);
  expect((await request.post(`${other}/models`, { data: { id: "foreign" } })).status()).toBe(201);
  expect((await request.get("/controls/missing/data.csv")).status()).toBe(404);
  expect((await submit(request, path, "retry", { model: "foreign" })).status()).toBe(404);
  expect((await submit(request, path, "retry", { acceptable_holding_ms: 1.5 })).status()).toBe(422);
  expect((await submit(request, path, "retry", { acceptable_holding_ms: "100" })).status()).toBe(422);
  expect((await submit(request, path, "retry", { acceptable_holding_ms: -1 })).status()).toBe(422);
  expect((await submit(request, path, "retry", {
    acceptable_holding_ms: 0,
    unacceptable_holding_ms: 0,
    acceptable_to_unacceptable_transitions: 0,
    unacceptable_to_acceptable_transitions: 0,
  })).status()).toBe(422);
  expect((await submit(request, path, "")).status()).toBe(422);
  expect(await (await request.get(`${path}/data.csv`)).text()).toBe(header);

  const results = await Promise.all([
    ...Array.from({ length: 8 }, (_, i) => submit(request, path, `event-${i}`)),
    ...Array.from({ length: 8 }, () => submit(request, path, "retry")),
  ]);
  expect(results.map((response) => response.status())).toEqual(Array(16).fill(204));
  expect((await submit(request, path, "retry", { acceptable_holding_ms: 200 })).status()).toBe(409);
  expect(await (await request.get(`${path}/data.csv`)).text()).toBe(header +
    "sunset,evening,all-models,900,180,27,9\r\n");
});
