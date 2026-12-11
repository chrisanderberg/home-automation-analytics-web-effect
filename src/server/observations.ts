import type { DatabaseSync } from "node:sqlite";
import { Effect, Schema } from "effect";
import type { Hono } from "hono";
import { counterFields, Evidence, evidenceFields } from "../evidence.ts";
import { maximumCounter, readEvidence, recordObservation } from "./evidence.ts";
import { databaseOperation, RequestError, requireJson, runRequest } from "./requests.ts";

const decodeObservation = Schema.decodeUnknownEffect(Evidence, { onExcessProperty: "error" });

function parseObservation(text: string): unknown {
  // Node supplies the original integer token before rounding by Number.
  return JSON.parse(text, (_key, value: unknown, context?: { source?: string }) => {
    if (typeof value === "number" && context?.source && /^-?(?:0|[1-9][0-9]{0,18})$/.test(context.source)) {
      return BigInt(context.source);
    }
    return value;
  });
}

function exportCsv(db: DatabaseSync, control: string) {
  // Identifiers only contain ASCII letters, digits, hyphens and underscores.
  const rows = readEvidence(db, control).map((row) => evidenceFields.map((field) => row[field]).join(","));
  return [evidenceFields.join(","), ...rows, ""].join("\r\n");
}

export function registerObservations(app: Hono, db: DatabaseSync) {
  app.post("/controls/:control/observations", (c) => {
    const control = c.req.param("control");
    const record = Effect.gen(function* () {
      const key = c.req.header("Idempotency-Key")?.trim();
      if (key === "") return yield* Effect.fail(new RequestError(422, "Idempotency-Key cannot be blank."));

      const body = yield* requireJson(c, parseObservation);
      const increment = yield* decodeObservation(body).pipe(Effect.mapError(() =>
        new RequestError(422, "Provide model, condition, variant, and four nonnegative integer counters."),
      ));
      if (counterFields.some((field) => increment[field] < 0n || increment[field] > maximumCounter)) {
        return yield* Effect.fail(new RequestError(422, "Counters must be between 0 and 9223372036854775807."));
      }
      if (counterFields.every((field) => increment[field] === 0n)) {
        return yield* Effect.fail(new RequestError(422, "At least one increment must be positive."));
      }

      yield* databaseOperation(() => recordObservation(db, control, key, increment));
    });
    return runRequest(c, "submit.observations", record, 204);
  });

  app.get("/controls/:control/data.csv", (c) => {
    const control = c.req.param("control");
    const csv = databaseOperation(() => exportCsv(db, control));
    return runRequest(c, "export.evidence", csv, 200, (body) => c.body(body, 200, {
      "Content-Type": "text/csv; charset=utf-8",
    }));
  });
}
