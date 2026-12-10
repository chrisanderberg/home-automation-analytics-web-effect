import { Effect, Schema } from "effect";
import { Command, type Update } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import type { Definition } from "../definitions.ts";
import { controlPath, json } from "./http.ts";
import type { Message } from "./main.ts";
import "./comparison.css";

const metrics = {
  stationary: "Stationary acceptability (%)",
  observed: "Observed acceptability (%)",
  acceptable_holding_ms: "Acceptable holding duration (ms)",
  unacceptable_holding_ms: "Unacceptable holding duration (ms)",
  acceptable_to_unacceptable_transitions: "Acceptable → unacceptable transitions",
  unacceptable_to_acceptable_transitions: "Unacceptable → acceptable transitions",
} as const;

const Side = Schema.Struct({
  rank: Schema.NullOr(Schema.Number),
  reasons: Schema.Array(Schema.String),
  stationary: Schema.NullOr(Schema.String),
  observed: Schema.NullOr(Schema.String),
  acceptable_holding_ms: Schema.String,
  unacceptable_holding_ms: Schema.String,
  acceptable_to_unacceptable_transitions: Schema.String,
  unacceptable_to_acceptable_transitions: Schema.String,
});
const pair = { model: Schema.String, condition: Schema.String };
const Compared = Schema.Struct({
  ...pair, before: Side, after: Side, rankChange: Schema.Number, stationaryChange: Schema.String,
});
const Excluded = Schema.Struct({ ...pair, before: Schema.NullOr(Side), after: Schema.NullOr(Side) });
const Report = Schema.Struct({
  before: Schema.String,
  after: Schema.String,
  compared: Schema.Array(Compared),
  excluded: Schema.Array(Excluded),
});
const Direction = Schema.Literals(["before", "after"]);
const selection = { before: Schema.String, after: Schema.String };
export const ComparisonState = Schema.Struct({
  ...selection,
  report: Schema.NullOr(Report),
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});
type State = typeof ComparisonState.Type;

export const initialComparison: State = { before: "", after: "", report: null, pending: false, error: null };

const Loaded = Schema.TaggedStruct("ComparisonLoaded", { report: Report });
const Failed = Schema.TaggedStruct("ComparisonFailed", { message: Schema.String });
export const ComparisonMessage = Schema.Union([
  Loaded, Failed,
  Schema.TaggedStruct("ComparisonSelected", { direction: Direction, value: Schema.String }),
  Schema.TaggedStruct("ComparisonRequested", {}),
]);
type ComparisonMessage = typeof ComparisonMessage.Type;

const decodeReport = Schema.decodeUnknownSync(Report);
const loadComparison = Command.define("LoadComparison", {
  args: { control: Schema.String, ...selection },
  messages: [Loaded, Failed],
  execute: ({ control, before, after }) => Effect.tryPromise({
    try: async (signal) => {
      const query = new URLSearchParams({ before, after });
      const report = decodeReport(await json(`${controlPath(control)}/comparison?${query}`, signal));
      return { _tag: "ComparisonLoaded" as const, report };
    },
    catch: (error): typeof Failed.Type => ({
      _tag: "ComparisonFailed", message: error instanceof Error ? error.message : String(error),
    }),
  }).pipe(Effect.catch(Effect.succeed)),
});

export function updateComparison(model: State, message: ComparisonMessage, control: string | null):
  Update.Return<State, ComparisonMessage> {
  switch (message._tag) {
    case "ComparisonSelected":
      return { model: { ...model, [message.direction]: message.value, report: null, error: null } };
    case "ComparisonRequested":
      if (model.pending || !control) return { model };
      return {
        model: { ...model, pending: true, error: null, report: null },
        commands: [loadComparison({ control, before: model.before, after: model.after })],
      };
    case "ComparisonLoaded":
      return { model: { ...model, pending: false, report: message.report } };
    case "ComparisonFailed":
      return { model: { ...model, pending: false, error: message.message } };
  }
}

type Builder = HtmlBuilder<Message>;
type Row = typeof Excluded.Type;

function diagnostics(h: Builder, row: Row) {
  const lines = [
    ...(row.before?.reasons ?? ["No observation"]).map((reason) => h.li([], [h.strong([], ["Before"]), ` ${reason}`])),
    ...(row.after?.reasons ?? ["No observation"]).map((reason) => h.li([], [h.strong([], ["After"]), ` ${reason}`])),
  ];
  return lines.length ? h.ul([], lines) : "None";
}

function evidence(h: Builder, row: Row) {
  return h.details([], [
    h.summary([], ["Inspect evidence"]),
    h.table([], [
      h.caption([], [`Evidence for ${row.model} / ${row.condition}`]),
      h.thead([], [h.tr([], ["Measure", "Before", "After"].map((title) => h.th([h.Scope("col")], [title])))]),
      h.tbody([], (Object.keys(metrics) as (keyof typeof metrics)[]).map((metric) =>
        h.tr([], [
          h.th([h.Scope("row")], [metrics[metric]]),
          h.td([], [row.before?.[metric] ?? "N/A"]),
          h.td([], [row.after?.[metric] ?? "N/A"]),
        ]),
      )),
    ]),
  ]);
}

function movement(change: number) {
  if (change === 0) return "Unchanged";
  const places = Math.abs(change);
  const label = places === 1 ? "place" : "places";
  return change < 0 ? `↑ ${places} ${label} gained` : `↓ ${places} ${label} lost`;
}

function comparisonTable(h: Builder, name: string, headings: string[], rows: ReturnType<Builder["tr"]>[]) {
  return h.div([h.Class("comparison-scroll"), h.Tabindex(0), h.Role("region"), h.AriaLabel(name)], [
    h.table([], [
      h.caption([], [name]),
      h.thead([], [h.tr([], headings.map((heading) => h.th([h.Scope("col")], [heading])))]),
      h.tbody([], rows),
    ]),
  ]);
}

function reportView(h: Builder, report: typeof Report.Type) {
  return h.div([h.Class("comparison-results")], [
    h.p([], [`Before ${report.before} → After ${report.after}`]),
    h.p([], ["Ranks use combinations rankable in both variants. Score change is After minus Before in percentage points."]),
    report.compared.length ? comparisonTable(h, "Comparison ranks",
      ["Model", "Condition", "Before rank", "After rank", "Movement", "Change (pp)", "Diagnostics", "Evidence"],
      report.compared.map((row) => h.tr([], [
        h.th([h.Scope("row")], [row.model]),
        h.td([], [row.condition]),
        h.td([], [String(row.before.rank)]),
        h.td([], [String(row.after.rank)]),
        h.td([], [movement(row.rankChange)]),
        h.td([], [row.stationaryChange.startsWith("-") ? row.stationaryChange : `+${row.stationaryChange}`]),
        h.td([], [diagnostics(h, row)]),
        h.td([], [evidence(h, row)]),
      ])),
    ) : h.p([h.Role("status")], ["No common rankable combinations."]),
    report.excluded.length ? comparisonTable(h, "Excluded combinations",
      ["Model", "Condition", "Diagnostics", "Evidence"],
      report.excluded.map((row) => h.tr([], [
        h.th([h.Scope("row")], [row.model]),
        h.td([], [row.condition]),
        h.td([], [diagnostics(h, row)]),
        h.td([], [evidence(h, row)]),
      ])),
    ) : null,
  ]);
}

export function comparisonView(h: Builder, state: State, variants: readonly Definition[]) {
  const selector = (direction: typeof Direction.Type, label: string) => h.label([], [
    label,
    h.select([
      h.AriaLabel(label), h.Required(true), h.Value(state[direction]),
      h.OnChange((value) => ({ _tag: "ComparisonSelected", direction, value })),
    ], [
      h.option([h.Value(""), h.Selected(state[direction] === "")], ["Select a variant"]),
      ...variants.map((variant) => h.option([
        h.Key(variant.id), h.Value(variant.id), h.Selected(state[direction] === variant.id),
      ], [variant.name ? `${variant.name} (${variant.id})` : variant.id])),
    ]),
  ]);

  return h.section([h.Class("collection comparison"), h.AriaLabel("Compare evaluation variants")], [
    h.h3([], ["Compare evaluation variants"]),
    variants.length < 2 ? h.p([], ["Add at least two evaluation variants to compare."]) :
      h.form([h.OnSubmit({ _tag: "ComparisonRequested" })], [
        h.fieldset([h.Class("comparison-selection"), h.Disabled(state.pending)], [
          selector("before", "Before"),
          selector("after", "After"),
          h.button([h.Type("submit"), h.Class("primary")], ["Compare variants"]),
        ]),
      ]),
    state.pending ? h.p([h.Role("status")], ["Comparing variants…"]) : null,
    state.error ? h.p([h.Role("alert"), h.Class("error")], [state.error]) : null,
    state.report ? reportView(h, state.report) : null,
  ]);
}
