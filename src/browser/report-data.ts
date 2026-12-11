import { Schema } from "effect";
import { Definition } from "../definitions.ts";
import { counterFields, dimensionFields, evidenceFields, Evidence } from "../evidence.ts";
import { controlPath, json } from "./http.ts";

const Definitions = Schema.Array(Definition);
const decodeDefinitions = Schema.decodeUnknownSync(Definitions);
const decodeEvidence = Schema.decodeUnknownSync(Evidence);

export const ReportData = Schema.Struct({
  models: Definitions,
  conditions: Definitions,
  variants: Definitions,
  evidence: Schema.Array(Evidence),
});

async function loadEvidence(path: string, signal: AbortSignal) {
  const response = await fetch(`${path}/data.csv`, { signal });
  if (!response.ok) throw new Error(`Could not load evidence (${response.status}).`);
  const [header, ...rows] = (await response.text()).trimEnd().split(/\r?\n/);
  if (header !== evidenceFields.join(",")) throw new Error("Unexpected evidence CSV header.");

  return rows.map((row) => {
    // Identifiers cannot contain commas or line breaks, and the four counters are decimal integers.
    const values = row.split(",");
    const dimensions = values.slice(0, dimensionFields.length);
    const counters = values.slice(dimensionFields.length);
    if (values.length !== evidenceFields.length || counters.some((counter) => !/^\d+$/.test(counter))) {
      throw new Error("Invalid evidence CSV row.");
    }
    return decodeEvidence(Object.fromEntries([
      ...dimensionFields.map((field, index) => [field, dimensions[index]]),
      ...counterFields.map((field, index) => [field, BigInt(counters[index])]),
    ]));
  });
}

export async function loadReportData(controlId: string, signal: AbortSignal): Promise<typeof ReportData.Type> {
  const path = controlPath(controlId);
  const [models, conditions, variants, evidence] = await Promise.all([
    json(`${path}/models`, signal).then(decodeDefinitions),
    json(`${path}/conditions`, signal).then(decodeDefinitions),
    json(`${path}/variants`, signal).then(decodeDefinitions),
    loadEvidence(path, signal),
  ]);
  return { models, conditions, variants, evidence };
}
