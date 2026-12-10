import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

type Counters = readonly [acceptable: number, unacceptable: number, au: number, ua: number];

function counterFields<Value>(
  [acceptable, unacceptable, au, ua]: readonly [Value, Value, Value, Value],
) {
  return {
    acceptable_holding_ms: acceptable,
    unacceptable_holding_ms: unacceptable,
    acceptable_to_unacceptable_transitions: au,
    unacceptable_to_acceptable_transitions: ua,
  };
}

const fixed: Counters = [10, 10, 1, 1];

// Hand-calculated totals after each acknowledged write, starting from the seed.
// Sunset starts at 20% stationary in Before (1 of 5 transitions with equal holding
// durations). After the first write, transition counts agree, so its score is 30/50.
const states = [
  {
    before: [10, 10, 4, 1], beforeScores: [20, 50], beforeRank: 2,
    after: [10, 10, 1, 4], afterScores: [80, 50], afterRank: 1, change: 60,
  },
  {
    before: [30, 20, 5, 5], beforeScores: [60, 60], beforeRank: 1,
    after: [10, 10, 1, 4], afterScores: [80, 50], afterRank: 1, change: 20,
  },
  {
    before: [30, 20, 5, 5], beforeScores: [60, 60], beforeRank: 1,
    after: [20, 30, 5, 5], afterScores: [40, 40], afterRank: 2, change: -20,
  },
  {
    before: [40, 60, 10, 10], beforeScores: [40, 40], beforeRank: 2,
    after: [20, 30, 5, 5], afterScores: [40, 40], afterRank: 2, change: 0,
  },
  {
    before: [40, 60, 10, 10], beforeScores: [40, 40], beforeRank: 2,
    after: [60, 40, 10, 10], afterScores: [60, 60], afterRank: 1, change: 20,
  },
] as const;

function ranking(sunset: Counters, [stationary, observed]: readonly [number, number], sunsetRank: number) {
  return [
    { model: "fixed", values: fixed, stationary: 50, observed: 50, rank: 3 - sunsetRank },
    { model: "sunset", values: sunset, stationary, observed, rank: sunsetRank },
  ].map(({ model, values, stationary, observed, rank }) => ({
    model,
    condition: "evening",
    rank,
    status: "ranked",
    reasons: [],
    stationary: stationary.toFixed(6),
    observed: observed.toFixed(6),
    counters: counterFields([String(values[0]), String(values[1]), String(values[2]), String(values[3])]),
  })).sort((a, b) => a.rank - b.rank);
}

function comparisonSide({ rank, reasons, stationary, observed, counters }: ReturnType<typeof ranking>[number]) {
  return { rank, reasons, stationary, observed, ...counters };
}

const snapshots = states.map((state) => {
  const before = ranking(state.before, state.beforeScores, state.beforeRank);
  const after = ranking(state.after, state.afterScores, state.afterRank);
  return {
    csv: [
      "model,condition,variant,acceptable_holding_ms,unacceptable_holding_ms,acceptable_to_unacceptable_transitions,unacceptable_to_acceptable_transitions",
      ["fixed", "evening", "after", ...fixed].join(","),
      ["fixed", "evening", "before", ...fixed].join(","),
      ["sunset", "evening", "after", ...state.after].join(","),
      ["sunset", "evening", "before", ...state.before].join(","),
      "",
    ].join("\r\n"),
    before,
    after,
    comparison: {
      before: "before",
      after: "after",
      compared: after.map((row) => {
        const beforeRow = before.find((candidate) => candidate.model === row.model)!;
        return {
          model: row.model,
          condition: row.condition,
          before: comparisonSide(beforeRow),
          after: comparisonSide(row),
          rankChange: row.rank - beforeRow.rank,
          stationaryChange: (row.model === "sunset" ? state.change : 0).toFixed(6),
        };
      }),
      excluded: [],
    },
  };
});

test("CSV, rankings, and comparison each show a complete committed state during ingestion", { tag: "@api" }, async ({ request }) => {
  const id = `concurrent-reads-${randomUUID()}`;
  const path = `/controls/${id}`;
  expect((await request.post("/controls", { data: { id } })).status()).toBe(201);
  for (const [collection, ids] of Object.entries({
    models: ["fixed", "sunset"], conditions: ["evening"], variants: ["before", "after"],
  })) {
    for (const id of ids) {
      expect((await request.post(`${path}/${collection}`, { data: { id } })).status()).toBe(201);
    }
  }

  async function submit(key: string, model: string, variant: string, counters: Counters) {
    const response = await request.post(`${path}/observations`, {
      headers: { "Idempotency-Key": key },
      data: { model, condition: "evening", variant, ...counterFields(counters) },
    });
    expect(response.status(), key).toBe(204);
  }

  for (const variant of ["before", "after"] as const) {
    await submit(`seed-fixed-${variant}`, "fixed", variant, fixed);
    await submit(`seed-sunset-${variant}`, "sunset", variant, states[0][variant]);
  }

  const endpoints = {
    csv: "data.csv",
    before: "reports/ranking/before",
    after: "reports/ranking/after",
    comparison: "comparison?before=before&after=after",
  } as const;
  const reads = (allowed: typeof snapshots) => (
    Object.keys(endpoints) as (keyof typeof endpoints)[]
  ).map(async (report) => {
    const response = await request.get(`${path}/${endpoints[report]}`);
    expect(response.status(), endpoints[report]).toBe(200);
    const actual: unknown = report === "csv" ? await response.text() : await response.json();
    expect(allowed.map((snapshot) => snapshot[report]), endpoints[report]).toContainEqual(actual);
  });

  const increments = [
    ["before", [20, 10, 1, 4]],
    ["after", [10, 20, 4, 1]],
    ["before", [10, 40, 5, 5]],
    ["after", [40, 10, 5, 5]],
  ] as const;

  await test.step("Read the seeded evidence and reports", async () => {
    await Promise.all(reads(snapshots.slice(0, 1)));
  });
  await test.step("Read reports across a sequence of ingestion commits", async () => {
    const pendingReads: Promise<void>[] = [];
    try {
      for (const [index, [variant, counters]] of increments.entries()) {
        // Reads can outlive this write and overlap later writes. Only the writes
        // are ordered. A new read can see the current prefix or a later one.
        const batch = reads(snapshots.slice(index));
        // Attach a rejection handler immediately and report the failure when
        // draining the batch, even if a later write is still in flight.
        for (const read of batch) void read.catch(() => {});
        pendingReads.push(...batch);
        await submit(`increment-${index + 1}`, "sunset", variant, counters);
      }
    } finally {
      await Promise.all(pendingReads);
    }
  });
  await test.step("Verify exact final totals, scores, and ranks", async () => {
    await Promise.all(reads(snapshots.slice(-1)));
  });
});
