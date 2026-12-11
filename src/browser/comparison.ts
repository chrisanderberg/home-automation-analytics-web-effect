import { Effect, Schema } from "effect";
import { Command, Runtime, type Update } from "foldkit";
import type { Html, HtmlBuilder } from "foldkit/html";
import { Definition } from "../definitions.ts";
import { assessEvidence, formatPercent, rankScores, type ExactScore } from "../report-ranking.ts";
import { failureMessage, listControls } from "./http.ts";
import { reportPage } from "./report-page.ts";
import { loadReportData, ReportData } from "./report-data.ts";
import "./comparison.css";

const Controls = Schema.Array(Definition);
const Side = Schema.Literals(["before", "after"]);
const Model = Schema.Struct({
  controls: Schema.NullOr(Controls),
  data: Schema.NullOr(ReportData),
  error: Schema.NullOr(Schema.String),
  before: Schema.String,
  after: Schema.String,
  inspected: Schema.NullOr(Schema.String),
});
type Model = typeof Model.Type;
const Loaded = Schema.TaggedStruct("Loaded", { controls: Controls });
const DataLoaded = Schema.TaggedStruct("DataLoaded", { data: ReportData });
const Failed = Schema.TaggedStruct("Failed", { error: Schema.String });
const Selected = Schema.TaggedStruct("Selected", { side: Side, variant: Schema.String });
const Inspect = Schema.TaggedStruct("Inspect", { pair: Schema.String });
type Message = typeof Loaded.Type | typeof DataLoaded.Type | typeof Failed.Type |
  typeof Selected.Type | typeof Inspect.Type;
type Builder = HtmlBuilder<Message>;

const failed = (error: unknown): typeof Failed.Type => ({ _tag: "Failed", error: failureMessage(error) });
const loadControls = Command.define("LoadComparisonControls", {
  args: {},
  messages: [Loaded, Failed],
  execute: () => Effect.tryPromise({
    try: async (signal) => ({ _tag: "Loaded" as const, controls: await listControls(signal) }),
    catch: failed,
  }).pipe(Effect.catch(Effect.succeed)),
});
const loadData = Command.define("LoadComparisonData", {
  args: { controlId: Schema.String },
  messages: [DataLoaded, Failed],
  execute: ({ controlId }) => Effect.tryPromise({
    try: async (signal) => ({ _tag: "DataLoaded" as const, data: await loadReportData(controlId, signal) }),
    catch: failed,
  }).pipe(Effect.catch(Effect.succeed)),
});

type Evidence = typeof ReportData.Type.evidence[number];
type Assessment = ReturnType<typeof assessEvidence>;
type Reading = { evidence: Evidence; assessment: Assessment };
type RankedReading = Reading & { score: ExactScore };
type Pair = { key: string; model: string; condition: string; before?: Reading; after?: Reading };

function comparable(reading: Reading | undefined): RankedReading | null {
  const score = reading?.assessment.stationary;
  return reading && score ? { ...reading, score } : null;
}

function comparison(data: typeof ReportData.Type, before: string, after: string) {
  const pairs = new Map<string, Pair>();
  for (const evidence of data.evidence) {
    const { model, condition, variant } = evidence;
    if (variant !== before && variant !== after) continue;
    const key = `${model}/${condition}`;
    const pair = pairs.get(key) ?? { key, model, condition };
    pair[variant === before ? "before" : "after"] = { evidence, assessment: assessEvidence(evidence) };
    pairs.set(key, pair);
  }
  const included: (Pair & { before: RankedReading; after: RankedReading })[] = [];
  const excluded: Pair[] = [];
  for (const pair of pairs.values()) {
    const before = comparable(pair.before);
    const after = comparable(pair.after);
    if (before && after) included.push({ ...pair, before, after });
    else excluded.push(pair);
  }
  const beforeRanks = rankScores(included.map(({ key, before }) => ({ key, score: before.score })));
  const afterRanks = rankScores(included.map(({ key, after }) => ({ key, score: after.score })));
  return {
    excluded,
    included: included.map((pair) => ({
      ...pair,
      beforeRank: beforeRanks.get(pair.key)!.rank,
      afterRank: afterRanks.get(pair.key)!.rank,
    })),
  };
}

function movement(gained: number) {
  if (gained === 0) return "Unchanged";
  const places = Math.abs(gained);
  return `${gained > 0 ? "Gained" : "Lost"} ${places} ${places === 1 ? "place" : "places"}`;
}

function scoreChange(before: ExactScore, after: ExactScore) {
  const delta = after.numerator * before.denominator - before.numerator * after.denominator;
  const amount = formatPercent({
    numerator: delta,
    denominator: before.denominator * after.denominator,
  }).replace(/%$/, "");
  const sign = Number(amount) > 0 ? "+" : "";
  return `${sign}${amount} pp`;
}

function evidenceState(reading: Reading | undefined) {
  if (!reading) return "No observations";
  if (reading.assessment.stationary) return "Rankable";
  return `Unrankable: ${reading.assessment.diagnostics.join(" ")}`;
}

function comparisonTable(h: Builder, title: string, headings: string[], rows: Html[]) {
  return h.div([h.Class("comparison-table"), h.Tabindex(0), h.Role("region"), h.AriaLabel(title)], [
    h.table([], [
      h.caption([], [title]),
      h.thead([], [h.tr([], headings.map((heading) => h.th([h.Scope("col")], [heading])))]),
      h.tbody([], rows),
    ]),
  ]);
}

function evidenceView(h: Builder, pair: Pair, title: string) {
  const measures: readonly [string, (reading: Reading) => string][] = [
    ["Observed acceptability", ({ assessment }) => formatPercent(assessment.observed)],
    ["Stationary acceptability", ({ assessment }) => formatPercent(assessment.stationary)],
    ["Acceptable duration (ms)", ({ evidence }) => String(evidence.acceptable_holding_ms)],
    ["Unacceptable duration (ms)", ({ evidence }) => String(evidence.unacceptable_holding_ms)],
    ["Transitions into unacceptable", ({ evidence }) => String(evidence.acceptable_to_unacceptable_transitions)],
    ["Transitions into acceptable", ({ evidence }) => String(evidence.unacceptable_to_acceptable_transitions)],
    ["Diagnostics", ({ assessment }) => assessment.diagnostics.join(" ") || "None"],
  ];
  return h.div([h.Id("comparison-evidence")], [
    comparisonTable(h, title, ["Measure", "Before", "After"], measures.map(([label, value]) =>
      h.tr([], [
        h.th([h.Scope("row")], [label]),
        h.td([], [pair.before ? value(pair.before) : "No observations"]),
        h.td([], [pair.after ? value(pair.after) : "No observations"]),
      ]))),
  ]);
}

function reportView(h: Builder, model: Model, data: typeof ReportData.Type) {
  if (data.variants.length < 2) return h.p([], ["Add at least two evaluation variants to compare."]);
  const select = (side: typeof Side.Type, label: string) => h.label([], [
    label,
    h.select([
      h.AriaLabel(label), h.Value(model[side]),
      h.OnChange((variant) => ({ _tag: "Selected", side, variant })),
    ], [
      h.option([h.Value(""), h.Selected(model[side] === "")], ["Select a variant"]),
      ...data.variants.map(({ id, name }) =>
        h.option([h.Key(id), h.Value(id), h.Selected(model[side] === id)], [name ? `${name} (${id})` : id])),
    ]),
  ]);

  const labels = (definitions: readonly Definition[]) => new Map(definitions.map(({ id, name }) =>
    [id, name && name !== id ? `${name} (${id})` : id]));
  const modelNames = labels(data.models);
  const conditionNames = labels(data.conditions);
  const name = (pair: Pair) => modelNames.get(pair.model) ?? pair.model;
  const condition = (pair: Pair) => conditionNames.get(pair.condition) ?? pair.condition;
  const pairName = (pair: Pair) => `${name(pair)} / ${condition(pair)}`;
  const pairHeading = (pair: Pair) => h.th([h.Scope("row")], [
    name(pair),
    h.button([
      h.Type("button"),
      h.AriaLabel(`Inspect ${pairName(pair)}`),
      h.AriaExpanded(model.inspected === pair.key),
      ...(model.inspected === pair.key ? [h.AriaControls("comparison-evidence")] : []),
      h.OnClick({ _tag: "Inspect", pair: pair.key }),
    ], ["Inspect"]),
  ]);
  const selector = h.fieldset([h.Class("comparison-selection")], [
    h.legend([], ["Evaluation variants"]), select("before", "Before"), select("after", "After"),
  ]);
  if (!model.before || !model.after) return h.div([], [selector]);
  if (model.before === model.after) {
    return h.div([], [selector, h.p([h.Role("status")], ["Choose two different evaluation variants."])]);
  }

  const { included, excluded } = comparison(data, model.before, model.after);
  const inspected = included.find(({ key }) => key === model.inspected) ??
    excluded.find(({ key }) => key === model.inspected);
  return h.div([], [
    selector,
    included.length ? h.p([], ["Ranks use pairs rankable in both variants. Stationary change is After minus Before in percentage points (pp)."]) : null,
    included.length ? comparisonTable(h, "Rank movement",
      ["Model", "Condition", "Before rank", "After rank", "Movement", "Stationary change"],
      included.map((pair) => h.tr([h.Key(pair.key)], [
        pairHeading(pair),
        h.td([], [condition(pair)]),
        h.td([], [String(pair.beforeRank)]),
        h.td([], [String(pair.afterRank)]),
        h.td([], [movement(pair.beforeRank - pair.afterRank)]),
        h.td([], [scoreChange(pair.before.score, pair.after.score)]),
      ])),
    ) : h.p([h.Role("status")], ["No model-condition pairs are rankable in both variants."]),
    excluded.length ? comparisonTable(h, "Excluded pairs",
      ["Model", "Condition", "Before evidence", "After evidence"],
      excluded.map((pair) => h.tr([h.Key(pair.key)], [
        pairHeading(pair),
        h.td([], [condition(pair)]),
        h.td([], [evidenceState(pair.before)]),
        h.td([], [evidenceState(pair.after)]),
      ])),
    ) : null,
    inspected ? evidenceView(h, inspected, `Evidence for ${pairName(inspected)}`) : null,
  ]);
}

export function runComparison(controlId: string | null) {
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: (): Update.Return<Model, Message> => ({
      model: { controls: null, error: null, data: null, before: "", after: "", inspected: null },
      commands: [loadControls({})],
    }),
    update: (model, message: Message) => {
      switch (message._tag) {
        case "Loaded":
          return {
            model: { ...model, controls: message.controls },
            commands: controlId && message.controls.some(({ id }) => id === controlId) ? [loadData({ controlId })] : [],
          };
        case "DataLoaded":
          return { model: { ...model, data: message.data } };
        case "Failed":
          return { model: { ...model, error: message.error } };
        case "Selected":
          return { model: { ...model, [message.side]: message.variant, inspected: null } };
        case "Inspect":
          return { model: { ...model, inspected: model.inspected === message.pair ? null : message.pair } };
      }
    },
    view: (model, h) => reportPage(h, "compare", model, controlId, () => model.data
      ? reportView(h, model, model.data)
      : h.p([h.Role(model.error ? "alert" : "status")], [model.error ?? "Loading comparison…"])),
  }));
}
