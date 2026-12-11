import { Effect, Schema } from "effect";
import { Command, Runtime } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import { Definition } from "../definitions.ts";
import type { EvidenceRow } from "../evidence.ts";
import { assessEvidence, formatPercent, rankScores } from "../report-ranking.ts";
import { failureMessage, listControls } from "./http.ts";
import { loadReportData, ReportData } from "./report-data.ts";
import { reportPage } from "./report-page.ts";
import "./single-variant.css";

const Controls = Schema.Array(Definition);
const Model = Schema.Struct({
  controls: Schema.NullOr(Controls),
  error: Schema.NullOr(Schema.String),
  report: Schema.NullOr(ReportData),
  reportError: Schema.NullOr(Schema.String),
  variant: Schema.NullOr(Schema.String),
  selected: Schema.NullOr(Schema.String),
});
type Model = typeof Model.Type;

const Loaded = Schema.TaggedStruct("Loaded", { controls: Controls });
const Failed = Schema.TaggedStruct("Failed", { error: Schema.String });
const ReportLoaded = Schema.TaggedStruct("ReportLoaded", { report: ReportData });
const ReportFailed = Schema.TaggedStruct("ReportFailed", { reportError: Schema.String });
const SelectVariant = Schema.TaggedStruct("SelectVariant", { variant: Schema.String });
const InspectEvidence = Schema.TaggedStruct("InspectEvidence", { key: Schema.String });
const Message = Schema.Union([Loaded, Failed, ReportLoaded, ReportFailed, SelectVariant, InspectEvidence]);
type Message = typeof Message.Type;

const loadControls = Command.define("LoadControls", {
  args: {},
  messages: [Loaded, Failed],
  execute: () => Effect.tryPromise({
    try: async (signal) => Loaded.make({ controls: await listControls(signal) }),
    catch: (error) => Failed.make({ error: failureMessage(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

const loadReport = Command.define("LoadRankReport", {
  args: { controlId: Schema.String },
  messages: [ReportLoaded, ReportFailed],
  execute: ({ controlId }) => Effect.tryPromise({
    try: async (signal) => ReportLoaded.make({ report: await loadReportData(controlId, signal) }),
    catch: (error) => ReportFailed.make({ reportError: failureMessage(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

const pairKey = (model: string, condition: string) => `${model}/${condition}`;
const definitionName = ({ name, id }: Definition) => name || id;
const background = (position: number) => {
  const stops = [[159, 214, 167], [250, 222, 126], [238, 154, 155]];
  const segment = Math.min(Math.floor(position * 2), 1);
  const fraction = position * 2 - segment;
  const channels = stops[segment].map((start, i) => Math.round(start + fraction * (stops[segment + 1][i] - start)));
  return `rgb(${channels.join(", ")})`;
};

function evidenceDetails(
  h: HtmlBuilder<Message>,
  row: EvidenceRow,
  assessment: ReturnType<typeof assessEvidence>,
  model: Definition,
  condition: Definition,
) {
  const metrics = [
    ["Observed acceptability", formatPercent(assessment.observed)],
    ["Stationary acceptability", formatPercent(assessment.stationary)],
    ["Acceptable holding duration", `${row.acceptable_holding_ms} ms`],
    ["Unacceptable holding duration", `${row.unacceptable_holding_ms} ms`],
    ["Transitions into unacceptable", String(row.acceptable_to_unacceptable_transitions)],
    ["Transitions into acceptable", String(row.unacceptable_to_acceptable_transitions)],
  ];
  return h.section([h.Class("rank-evidence"), h.AriaLabel("Selected evidence")], [
    h.h3([], [`${definitionName(model)} / ${definitionName(condition)}`]),
    h.dl([], metrics.map(([label, value]) => h.div([], [h.dt([], [label]), h.dd([], [value])]))),
    h.h4([], ["Diagnostics"]),
    assessment.diagnostics.length
      ? h.ul([], assessment.diagnostics.map((diagnostic) => h.li([], [diagnostic])))
      : h.p([], ["No diagnostics"]),
  ]);
}

function rankGrid(h: HtmlBuilder<Message>, report: typeof ReportData.Type, variant: string, selected: string | null) {
  const { models, conditions } = report;
  if (!models.length || !conditions.length) {
    return h.p([], ["Configure at least one model and one condition to view the grid."]);
  }

  const results = new Map(report.evidence.filter((row) => row.variant === variant).map((row) => [
    pairKey(row.model, row.condition), { row, assessment: assessEvidence(row) },
  ]));
  const ranks = rankScores([...results].flatMap(([key, { assessment }]) =>
    assessment.stationary ? [{ key, score: assessment.stationary }] : [],
  ));
  const result = selected === null ? undefined : results.get(selected);
  const selectedModel = models.find(({ id }) => id === result?.row.model);
  const selectedCondition = conditions.find(({ id }) => id === result?.row.condition);

  return h.div([], [
    h.div([h.Class("rank-legend")], [
      h.div([h.Class("rank-scale")], [
        h.span([], ["Best rank"]),
        h.span([h.Class("rank-gradient"), h.AriaHidden(true)], []),
        h.span([], ["Worst rank"]),
      ]),
      h.p([], ["Ranks are global within the variant. An exact tie uses the color halfway across its occupied positions."]),
      h.p([], ["No observations means no evidence was submitted. Unrankable means evidence exists but cannot yield a rank."]),
    ]),
    ranks.size === 0 ? h.p([], ["No combinations can be ranked in this variant."]) : null,
    h.div([h.Class("rank-grid"), h.Role("region"), h.AriaLabel("Ranking grid"), h.Tabindex(0)], [
      h.table([h.AriaLabel("Model ranks by condition")], [
        h.thead([], [h.tr([], [
          h.th([h.Scope("col")], ["Model"]),
          ...conditions.map((condition) => h.th([h.Key(condition.id), h.Scope("col")], [definitionName(condition)])),
        ])]),
        h.tbody([], models.map((model) => h.tr([h.Key(model.id)], [
          h.th([h.Scope("row")], [definitionName(model)]),
          ...conditions.map((condition) => {
            const key = pairKey(model.id, condition.id);
            const result = results.get(key);
            const rank = ranks.get(key);
            if (!result) return h.td([h.Key(condition.id), h.Class("rank-missing")], ["No observations"]);
            const warning = rank !== undefined && result.assessment.diagnostics.length > 0;
            const label = rank ? `Rank ${rank.rank}` : "Unrankable";
            return h.td([h.Key(condition.id)], [h.button([
              h.Type("button"),
              h.AriaPressed(key === selected ? "true" : "false"),
              h.AriaLabel(warning ? `${label}, warning` : label),
              h.Style(rank ? { backgroundColor: background(rank.position) } : {}),
              h.OnClick({ _tag: "InspectEvidence", key }),
            ], [label, warning ? h.small([], ["Warning"]) : null])]);
          }),
        ]))),
      ]),
    ]),
    h.div([h.AriaLive("polite")], [
      result && selectedModel && selectedCondition
        ? evidenceDetails(h, result.row, result.assessment, selectedModel, selectedCondition)
        : h.p([], ["Select a rank or an unrankable cell to inspect its evidence."]),
    ]),
  ]);
}

function viewReport(h: HtmlBuilder<Message>, { report, reportError, variant, selected }: Model) {
  if (!report) return h.p([h.Role(reportError ? "alert" : "status")], [reportError ?? "Loading report…"]);
  if (!report.variants.length) return h.p([], ["No evaluation variants configured for this control."]);

  const variantId = variant ?? report.variants[0].id;
  return h.div([], [
    h.label([], ["Evaluation variant", h.select([
      h.OnChange((variant) => ({ _tag: "SelectVariant", variant })),
    ], report.variants.map((definition) => h.option([
      h.Key(definition.id), h.Value(definition.id), h.Selected(definition.id === variantId),
    ], [definitionName(definition)])))]),
    rankGrid(h, report, variantId, selected),
  ]);
}

export function runSingleVariant(controlId: string | null) {
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: () => ({
      model: { controls: null, error: null, report: null, reportError: null, variant: null, selected: null },
      commands: [loadControls({})],
    }),
    update: (model, message: Message) => {
      switch (message._tag) {
        case "Loaded":
          return {
            model: { ...model, controls: message.controls },
            commands: controlId && message.controls.some(({ id }) => id === controlId)
              ? [loadReport({ controlId })] : [],
          };
        case "Failed": return { model: { ...model, error: message.error } };
        case "ReportLoaded": return { model: { ...model, report: message.report } };
        case "ReportFailed": return { model: { ...model, reportError: message.reportError } };
        case "SelectVariant": return { model: { ...model, variant: message.variant, selected: null } };
        case "InspectEvidence": return { model: { ...model, selected: message.key } };
      }
    },
    view: (model, h) => reportPage(h, "rank", model, controlId, () => viewReport(h, model)),
  }));
}
