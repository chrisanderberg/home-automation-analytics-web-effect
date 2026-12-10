import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { compared, excluded, observations, ranking } from "./fixtures/fastapi-parity.ts";

type Observation = readonly [
  model: string, condition: string, variant: string,
  acceptable: string, unacceptable: string, au: string, ua: string,
];

function observationCounters([, , , acceptable, unacceptable, au, ua]: Observation) {
  return {
    acceptable_holding_ms: acceptable,
    unacceptable_holding_ms: unacceptable,
    acceptable_to_unacceptable_transitions: au,
    unacceptable_to_acceptable_transitions: ua,
  };
}

async function submitEvidence(request: APIRequestContext, rows: readonly Observation[]) {
  const control = `parity-${randomUUID()}`;
  const path = `/controls/${control}`;
  const models = [...new Set(rows.map(([model]) => model))].sort();
  const conditions = [...new Set(rows.map(([, condition]) => condition))].sort();
  const variants = [...new Set(rows.map(([, , variant]) => variant))];

  expect((await request.post("/controls", { data: { id: control } })).status()).toBe(201);
  for (const [collection, ids] of Object.entries({ models, conditions, variants })) {
    for (const id of ids) {
      expect((await request.post(`${path}/${collection}`, { data: { id } })).status()).toBe(201);
    }
  }
  for (const [index, row] of rows.entries()) {
    const [model, condition, variant] = row;
    // Send the counter digits as JSON integers without passing through a JS number.
    const identifiers = Object.entries({ model, condition, variant })
      .map(([field, id]) => `${JSON.stringify(field)}:${JSON.stringify(id)}`);
    const counters = Object.entries(observationCounters(row))
      .map(([field, digits]) => `${JSON.stringify(field)}:${digits}`);
    const response = await request.post(`${path}/observations`, {
      headers: { "Idempotency-Key": `evidence-${index}`, "Content-Type": "application/json" },
      data: `{${[...identifiers, ...counters].join(",")}}`,
    });
    expect(response.status(), `${variant}/${model}/${condition}`).toBe(204);
  }
  return { path, models, conditions };
}

test("ranks sunset above fixed clock time with equal observed acceptability", { tag: "@api" }, async ({ request }) => {
  const sunset = ["sunset", "evening", "active", "100", "100", "1", "3"] as const;
  const fixedClock = ["fixed-clock", "evening", "active", "100", "100", "1", "1"] as const;
  const { path } = await submitEvidence(request, [fixedClock, sunset]);
  const report = await request.get(`${path}/reports/ranking/active`);

  expect(report.status()).toBe(200);
  // Equal holding durations leave the score at 3/(1+3) and 1/(1+1), respectively.
  expect(await report.json()).toEqual([
    {
      model: "sunset", condition: "evening", rank: 1, status: "ranked", reasons: [],
      stationary: "75.000000", observed: "50.000000", counters: observationCounters(sunset),
    },
    {
      model: "fixed-clock", condition: "evening", rank: 2, status: "ranked", reasons: [],
      stationary: "50.000000", observed: "50.000000", counters: observationCounters(fixedClock),
    },
  ]);
});

function referenceRanking(variant: keyof typeof ranking) {
  return ranking[variant].map(([model, condition, rank, stationary, observed, status, reasons]) => {
    const observation = observations.find(([m, c, v]) => m === model && c === condition && v === variant);
    if (!observation) throw new Error(`Missing reference input for ${variant}/${model}/${condition}`);
    return { model, condition, rank, stationary, observed, status, reasons, counters: observationCounters(observation) };
  });
}

test("matches complete FastAPI reference rankings", { tag: "@api" }, async ({ request }) => {
  const { path, models, conditions } = await submitEvidence(request, observations);

  for (const variant of ["before", "after"] as const) {
    const observed = referenceRanking(variant);
    const missing = models.flatMap((model) => conditions
      .filter((condition) => !observed.some((row) => row.model === model && row.condition === condition))
      .map((condition) => ({
        model, condition, rank: null, stationary: null, observed: null,
        status: "absent", reasons: [], counters: null,
      })));
    const report = await request.get(`${path}/reports/ranking/${variant}`);
    expect(report.status()).toBe(200);
    expect(await report.json(), `Ranking for ${variant}`).toEqual([...observed, ...missing]);
  }
});

test("matches the FastAPI reference comparison over the shared population", { tag: "@api" }, async ({ request }) => {
  const { path } = await submitEvidence(request, observations);
  const before = referenceRanking("before");
  const after = referenceRanking("after");

  // The prototype supplies the shared ranks separately. The scores, diagnostics and
  // counters on each side are the same as in that variant's standalone report.
  function side(rows: typeof before, model: string, condition: string, rank: number | null) {
    const row = rows.find((row) => row.model === model && row.condition === condition);
    if (!row) return null;
    const { stationary, observed, reasons, counters } = row;
    return { rank, stationary, observed, reasons, ...counters };
  }

  const comparison = await request.get(`${path}/comparison?before=before&after=after`);
  expect(comparison.status()).toBe(200);
  expect(await comparison.json()).toEqual({
    before: "before",
    after: "after",
    compared: compared.map(([model, condition, beforeRank, afterRank, rankChange, stationaryChange]) => ({
      model, condition, rankChange, stationaryChange,
      before: side(before, model, condition, beforeRank),
      after: side(after, model, condition, afterRank),
    })),
    excluded: excluded.map(([model, condition]) => ({
      model, condition,
      before: side(before, model, condition, null),
      after: side(after, model, condition, null),
    })),
  });
});
