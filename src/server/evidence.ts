import type { DatabaseSync } from "node:sqlite";
import { Schema } from "effect";
import { counterFields, dimensionFields, Evidence, evidenceFields, type EvidenceRow } from "../evidence.ts";
import { RequestError } from "./requests.ts";

export type { EvidenceRow } from "../evidence.ts";

const dimensionTables = {
  model: "models",
  condition: "conditions",
  variant: "variants",
} as const;

export const maximumCounter = 9223372036854775807n;

export function createEvidenceTables(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS evidence (
      control_id TEXT NOT NULL REFERENCES controls(id),
      model TEXT NOT NULL,
      condition TEXT NOT NULL,
      variant TEXT NOT NULL,
      ${counterFields.map((field) => `${field} INTEGER NOT NULL CHECK (${field} >= 0)`).join(",\n")},
      PRIMARY KEY (control_id, model, condition, variant),
      ${dimensionFields.map((field) =>
        `FOREIGN KEY (control_id, ${field}) REFERENCES ${dimensionTables[field]}(control_id, id)`
      ).join(",\n")}
    ) STRICT;
    CREATE TABLE IF NOT EXISTS observation_keys (
      control_id TEXT NOT NULL REFERENCES controls(id),
      key TEXT NOT NULL,
      payload TEXT NOT NULL,
      PRIMARY KEY (control_id, key)
    ) STRICT;
  `);
}

export function recordObservation(db: DatabaseSync, control: string, key: string | undefined, increment: EvidenceRow) {
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const field of dimensionFields) {
      const definition = db.prepare(`SELECT 1 FROM ${dimensionTables[field]} WHERE control_id = ? AND id = ?`)
        .get(control, increment[field]);
      if (!definition) throw new RequestError(404, "Unknown control or evaluation definition.");
    }

    const values = evidenceFields.map((field) => increment[field]);
    if (key !== undefined) {
      // Identifiers cannot contain commas, so this serialization is unambiguous.
      const payload = values.join(",");
      const submitted = db.prepare(`
        INSERT INTO observation_keys (control_id, key, payload) VALUES (?, ?, ?)
        ON CONFLICT DO NOTHING
      `).run(control, key, payload);
      if (!submitted.changes) {
        const existing = db.prepare("SELECT payload FROM observation_keys WHERE control_id = ? AND key = ?")
          .get(control, key);
        if (existing?.payload !== payload) {
          throw new RequestError(409, "Idempotency key already used for a different observation.");
        }
        db.exec("COMMIT");
        return;
      }
    }

    const updated = db.prepare(`
      INSERT INTO evidence (control_id, ${evidenceFields.join(", ")})
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (control_id, model, condition, variant) DO UPDATE SET
        ${counterFields.map((field) => `${field} = evidence.${field} + excluded.${field}`).join(", ")}
      WHERE ${counterFields.map((field) => `evidence.${field} <= ${maximumCounter} - excluded.${field}`).join(" AND ")}
    `).run(control, ...values);
    if (!updated.changes) throw new RequestError(409, "Accumulated evidence exceeds the counter limit.");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Read observed combinations across all variants of one control, with exact bigint counters. */
export function readEvidence(db: DatabaseSync, control: string): readonly EvidenceRow[] {
  if (!db.prepare("SELECT 1 FROM controls WHERE id = ?").get(control)) {
    throw new RequestError(404, "Control does not exist.");
  }
  const query = db.prepare(`
    SELECT ${evidenceFields.join(", ")}
    FROM evidence
    WHERE control_id = ?
    ORDER BY model, condition, variant
  `);
  query.setReadBigInts(true);
  return Schema.decodeUnknownSync(Schema.Array(Evidence))(query.all(control));
}
