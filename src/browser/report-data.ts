import { Effect, Schema } from "effect";
import { Command } from "foldkit";
import { counterFields, dimensionFields, evidenceFields, Evidence } from "../evidence.ts";
import { controlPath, Definitions, failureMessage, listControls, listDefinitions } from "./http.ts";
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

async function loadReportData(controlId: string, signal: AbortSignal): Promise<typeof ReportData.Type> {
  const path = controlPath(controlId);
  // Read evidence first so every referenced definition exists by the time we load the axes.
  const evidence = await loadEvidence(path, signal);
  const [models, conditions, variants] = await Promise.all([
    listDefinitions(controlId, "models", signal),
    listDefinitions(controlId, "conditions", signal),
    listDefinitions(controlId, "variants", signal),
  ]);
  return { models, conditions, variants, evidence };
}

const ControlsLoaded = Schema.TaggedStruct("ControlsLoaded", { controls: Definitions });
const ControlsFailed = Schema.TaggedStruct("ControlsFailed", { error: Schema.String });
const ReportLoaded = Schema.TaggedStruct("ReportLoaded", { report: ReportData });
const ReportFailed = Schema.TaggedStruct("ReportFailed", { reportError: Schema.String });

export const ReportLoadMessage = Schema.Union([ControlsLoaded, ControlsFailed, ReportLoaded, ReportFailed]);

export const loadControls = Command.define("LoadReportControls", {
  args: {},
  messages: [ControlsLoaded, ControlsFailed],
  execute: () => Effect.tryPromise({
    try: async (signal) => ControlsLoaded.make({ controls: await listControls(signal) }),
    catch: (error) => ControlsFailed.make({ error: failureMessage(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

const loadReport = Command.define("LoadReport", {
  args: { controlId: Schema.String },
  messages: [ReportLoaded, ReportFailed],
  execute: ({ controlId }) => Effect.tryPromise({
    try: async (signal) => ReportLoaded.make({ report: await loadReportData(controlId, signal) }),
    catch: (error) => ReportFailed.make({ reportError: failureMessage(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

export function loadSelectedReport(controlId: string | null, controls: typeof Definitions.Type) {
  return controlId && controls.some(({ id }) => id === controlId) ? [loadReport({ controlId })] : [];
}
