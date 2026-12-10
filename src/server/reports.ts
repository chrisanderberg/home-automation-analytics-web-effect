import type { DatabaseSync } from "node:sqlite";
import { Effect } from "effect";
import type { Hono } from "hono";
import { readEvidence } from "./evidence.ts";
import { percentage, rankEvidence } from "./ranking.ts";
import { diagnostic, RequestError, runRequest } from "./telemetry.ts";

function rankingReport(db: DatabaseSync, control: string, variant: string) {
  if (!db.prepare("SELECT 1 FROM variants WHERE control_id = ? AND id = ?").get(control, variant)) {
    throw new RequestError(404, "Evaluation variant does not exist for this control.");
  }

  const ranked = rankEvidence(readEvidence(db, control, variant)).map((row) => ({
    model: row.evidence.model,
    condition: row.evidence.condition,
    rank: row.rank,
    status: row.status,
    reasons: row.reasons,
    stationary: row.stationary && percentage(row.stationary),
    observed: row.observed && percentage(row.observed),
    counters: {
      acceptable_holding_ms: String(row.evidence.acceptable_holding_ms),
      unacceptable_holding_ms: String(row.evidence.unacceptable_holding_ms),
      acceptable_to_unacceptable_transitions: String(row.evidence.acceptable_to_unacceptable_transitions),
      unacceptable_to_acceptable_transitions: String(row.evidence.unacceptable_to_acceptable_transitions),
    },
  }));

  const keys = new Set(ranked.map(({ model, condition }) => `${model}/${condition}`));
  const models = db.prepare("SELECT id FROM models WHERE control_id = ? ORDER BY id").all(control);
  const conditions = db.prepare("SELECT id FROM conditions WHERE control_id = ? ORDER BY id").all(control);
  const missing = models.flatMap(({ id: model }) => conditions.flatMap(({ id: condition }) =>
    keys.has(`${model}/${condition}`) ? [] : [{
      model,
      condition,
      rank: null,
      status: "absent" as const,
      reasons: [],
      stationary: null,
      observed: null,
      counters: null,
    }],
  ));
  return [...ranked, ...missing];
}

export function registerRankingReport(app: Hono, db: DatabaseSync) {
  app.get("/controls/:control/reports/ranking/:variant", (c) => {
    const { control, variant } = c.req.param();
    const report = Effect.try({
      try: () => rankingReport(db, control, variant),
      catch: (error) => error,
    }).pipe(
      Effect.tap(() => diagnostic("sqlite.completed", { operation: "rankingReport", control, variant })),
      Effect.withSpan("sqlite.rankingReport"),
    );
    return runRequest(c, "report.ranking", report, 200);
  });
}
