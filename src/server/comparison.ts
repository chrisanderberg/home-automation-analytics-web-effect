import type { DatabaseSync } from "node:sqlite";
import { Effect } from "effect";
import type { Hono } from "hono";
import { assessEvidence, rankEvidence, percentage, subtractRatios } from "./ranking.ts";
import { readEvidence, type EvidenceRow } from "./evidence.ts";
import { RequestError, runRequest } from "./telemetry.ts";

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
    acceptable_holding_ms: String(evidence.acceptable_holding_ms),
    unacceptable_holding_ms: String(evidence.unacceptable_holding_ms),
    acceptable_to_unacceptable_transitions: String(evidence.acceptable_to_unacceptable_transitions),
    unacceptable_to_acceptable_transitions: String(evidence.unacceptable_to_acceptable_transitions),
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
  app.get("/controls/:control/comparison", (c) => runRequest(c, "report.comparison", Effect.try({
    try: () => {
      const control = c.req.param("control");
      const { before, after } = c.req.query();
      if (!before || !after || before === after) {
        throw new RequestError(422, "Select two distinct evaluation variants.");
      }
      const rows = readEvidence(db, control);
      const variantExists = db.prepare("SELECT 1 FROM variants WHERE control_id = ? AND id = ?");
      if (!variantExists.get(control, before) || !variantExists.get(control, after)) {
        throw new RequestError(404, "Unknown evaluation variant for this control.");
      }
      return compareVariants(rows, before, after);
    },
    catch: (error) => error,
  }), 200));
}
