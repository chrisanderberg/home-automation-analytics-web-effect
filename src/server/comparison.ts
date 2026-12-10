import type { DatabaseSync } from "node:sqlite";
import { Effect } from "effect";
import type { Hono } from "hono";
import { assessEvidence, rankEvidence, percentage, subtractRatios } from "./ranking.ts";
import { readEvidence, requireVariant, serializeCounters, type EvidenceRow } from "./evidence.ts";
import { diagnostic, RequestError, runRequest } from "./telemetry.ts";

type Side = ReturnType<typeof assessEvidence>;
type Pair = { model: string; condition: string; before?: Side; after?: Side };
type RankedSide = Side & { stationary: NonNullable<Side["stationary"]> };
type SharedPair = Pair & { before: RankedSide; after: RankedSide };

function isShared(pair: Pair): pair is SharedPair {
  return Boolean(pair.before?.stationary && pair.after?.stationary);
}

function present(side: Side | undefined, rank: number | null) {
  if (!side) return null;
  const { evidence, reasons, stationary, observed } = side;
  return {
    rank, reasons, observed: observed ? percentage(observed) : null,
    stationary: stationary ? percentage(stationary) : null,
    ...serializeCounters(evidence),
  };
}

function compareVariants(rows: readonly EvidenceRow[], before: string, after: string) {
  // readEvidence orders by model, condition, then variant, so equal ranks keep identity order.
  const pairs = new Map<string, Pair>();
  for (const evidence of rows) {
    const { variant, model, condition } = evidence;
    if (variant !== before && variant !== after) continue;
    const key = JSON.stringify([model, condition]);
    const pair = pairs.get(key) ?? { model, condition };
    pair[variant === before ? "before" : "after"] = assessEvidence(evidence);
    pairs.set(key, pair);
  }
  const shared = [...pairs.values()].filter(isShared);
  const keyOf = ({ model, condition }: { model: string; condition: string }) => JSON.stringify([model, condition]);
  const beforeRanks = new Map(rankEvidence(shared.map((pair) => pair.before.evidence))
    .map(({ evidence, rank }) => [keyOf(evidence), rank]));
  const afterRanks = rankEvidence(shared.map((pair) => pair.after.evidence));
  return {
    before, after,
    compared: afterRanks.map(({ evidence, rank }) => {
      const key = keyOf(evidence);
      const pair = pairs.get(key);
      const beforeRank = beforeRanks.get(key);
      if (!pair || !isShared(pair) || !beforeRank || !rank) {
        throw new Error("Expected a rank on each side of the comparison.");
      }
      const afterRank = rank;
      return {
        model: pair.model, condition: pair.condition,
        before: present(pair.before, beforeRank), after: present(pair.after, afterRank),
        rankChange: afterRank - beforeRank,
        stationaryChange: percentage(subtractRatios(pair.after.stationary, pair.before.stationary)),
      };
    }),
    excluded: [...pairs.values()].filter((pair) => !isShared(pair)).map((pair) => ({
      model: pair.model, condition: pair.condition,
      before: present(pair.before, null), after: present(pair.after, null),
    })),
  };
}

export function registerComparison(app: Hono, db: DatabaseSync) {
  app.get("/controls/:control/comparison", (c) => {
    const control = c.req.param("control");
    const { before, after } = c.req.query();
    const report = Effect.try({
      try: () => {
        if (!before || !after || before === after) {
          throw new RequestError(422, "Select two distinct evaluation variants.");
        }
        const rows = readEvidence(db, control);
        requireVariant(db, control, before);
        requireVariant(db, control, after);
        return compareVariants(rows, before, after);
      },
      catch: (error) => error,
    }).pipe(
      Effect.tap(() => diagnostic("sqlite.completed", { operation: "compareVariants", control, before, after })),
      Effect.withSpan("sqlite.compareVariants"),
    );
    return runRequest(c, "report.comparison", report, 200);
  });
}
